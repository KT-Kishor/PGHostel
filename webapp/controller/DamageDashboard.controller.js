sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/viz/ui5/controls/VizTooltip",
    "sap/viz/ui5/controls/common/feeds/FeedItem",
    "../model/formatter"
], function (BaseController, JSONModel, MessageToast, VizTooltip, FeedItem, Formatter) {
    "use strict";
    const DAMAGE_CHART_COLORS = [
        "#009EAC", "#F26D21", "#5B5FC7", "#F5BA42", "#B8478A",
        "#2EA86A", "#2E5283", "#B5CC3D", "#D63A2F", "#6B7F86",
        "#38B6C4", "#E27396", "#7A689D", "#2F8FE0", "#16794C"
    ];

    const _toHex = nValue => Math.max(0, Math.min(255, Math.round(nValue))).toString(16).padStart(2, "0");

    const _hslToHex = function (nHue, nSaturation, nLightness) {
        const nS = nSaturation / 100;
        const nL = nLightness / 100;
        const nC = (1 - Math.abs(2 * nL - 1)) * nS;
        const nX = nC * (1 - Math.abs((nHue / 60) % 2 - 1));
        const nM = nL - nC / 2;
        const aRgb = nHue < 60 ? [nC, nX, 0]
            : nHue < 120 ? [nX, nC, 0]
            : nHue < 180 ? [0, nC, nX]
            : nHue < 240 ? [0, nX, nC]
            : nHue < 300 ? [nX, 0, nC]
            : [nC, 0, nX];
        return `#${aRgb.map(nChannel => _toHex((nChannel + nM) * 255)).join("")}`;
    };

    // Use the fixed brand sequence first; only generate extra hues once a chart
    // needs more colors than the predefined palette provides.
    const _getDamageChartPalette = function (iCount) {
        const iSize = Math.max(iCount || 0, DAMAGE_CHART_COLORS.length);
        const aColors = DAMAGE_CHART_COLORS.slice(0, Math.min(iSize, DAMAGE_CHART_COLORS.length));
        for (let i = DAMAGE_CHART_COLORS.length; i < iSize; i++) {
            const nHue = (190 + i * 137.508) % 360;
            const nSaturation = i % 2 === 0 ? 68 : 58;
            const nLightness = i % 3 === 0 ? 38 : 46;
            aColors.push(_hslToHex(nHue, nSaturation, nLightness));
        }
        return aColors;
    };

    return BaseController.extend("sap.ui.com.project1.controller.DamageDashboard", {
        Formatter: Formatter,
        onInit: function () {
            this.getRouter().attachRoutePatternMatched(this._onRouteMatched, this);
            this.getView().setModel(new JSONModel({
                monthly: "column",
                daily: "pie",
                status: "line",
                payment: "bar"
            }), "chartTypeModel");
            this.getView().setModel(new JSONModel({
                propertyRules: [],
                dailyRules: [],
                propertyPalette: _getDamageChartPalette(0),
                dailyPalette: _getDamageChartPalette(0)
            }), "chartColorModel");
            this._connectDamageTooltip("idPropertyDamageChart");
            this._connectDamageTooltip("idDailyDamageChart");
        },

        onExit: function () {
            this.getRouter()?.detachRoutePatternMatched(this._onRouteMatched, this);
            BaseController.prototype.onExit.call(this);
        },

        _buildDamageColorRules: function (aRows, sDimensionName, sValueField, sLabelField, aPalette) {
            const aColors = aPalette || _getDamageChartPalette(aRows.length);
            return aRows.map((oRow, iIndex) => ({
                dataContext: { [sDimensionName]: oRow[sValueField] },
                displayName: oRow[sLabelField],
                properties: { color: aColors[iIndex % aColors.length] }
            }));
        },

        _connectDamageTooltip: function (sChartId) {
            const oChart = this.byId(sChartId);
            oChart.getDataset().setContext(["TotalCost", "RecoverCost"]);
            const oTooltip = new VizTooltip({ formatString: "0" });
            this.getView().addDependent(oTooltip);
            oTooltip.connect(oChart.getVizUid());
            oTooltip.addStyleClass("damageCostTooltip");
        },

        _onRouteMatched: async function (oEvent) {
            const sRoute = oEvent.getParameter("name");

            this._fromRoute = oEvent.getParameter("arguments").from;


            const bReturningFromDetails = this._bDashboardDetailsActive;
            this._bDashboardDetailsActive = sRoute === "RouteDamageDetails" && this._bDashboardActive;
            this._bDashboardActive = sRoute === "RouteDamageDashboard";
            if (!this._bDashboardActive) return;

            this.getBusyDialog()
            try {
                var LoginFUnction = await this.commonLoginFunction("ManageDamage");
                if (!LoginFUnction) return;
                this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
                const oLogin = this.getOwnerComponent().getModel("LoginModel")?.getData();
                if (!oLogin) {
                    return MessageToast.show(this.i18nModel.getText("Logindatanotfound"));
                }
                if (oLogin.Role === "SuperAdmin") {
                    this._aUserBranches = ["ALL"];
                }
                else if (oLogin.BranchCode) {
                    this._aUserBranches = oLogin.BranchCode.split(",").map(b => b.trim());
                }
                else {
                    return MessageToast.show(this.i18nModel.getText("Logindatanotfound"));
                }

                const oLoadedAccess = this._oDamageDrilldown?.oAccess;
                // The cached view still has its filter values (including blank dates) and chart models.
                if (bReturningFromDetails && oLoadedAccess && oLoadedAccess.UserID === oLogin.UserID &&
                    oLoadedAccess.Role === oLogin.Role && oLoadedAccess.BranchCode === oLogin.BranchCode) return;

                this._ViewDatePickersReadOnly(["id_DD_year"], this.getView());
                await this._loadUserBranches();
                this._setDefaultDates();
                await this.DD_search();
            } catch (err) {
                MessageToast.show("Something went wrong");
            } finally {
                this.closeBusyDialog()
            }
        },

        _loadUserBranches: async function () {
            const oData = await this.ajaxReadWithJQuery("HM_Branch", {});
            let aAllBranches = Array.isArray(oData.data) ? oData.data : [oData.data];
            let aFiltered;
            if (this._aUserBranches.includes("ALL")) {
                aFiltered = aAllBranches;
            } else {
                aFiltered = aAllBranches.filter(b =>
                    this._aUserBranches.includes(b.BranchID)
                );
            }
            this.getView().setModel(new JSONModel(aFiltered), "branchModel");
        },

        DD_onPressClear: function () {
            this.byId("id_DD_branch").setSelectedKeys([]);
            const oRange = this.byId("id_DD_year");
            if (oRange.getDateValue() || oRange.getSecondDateValue() || oRange.getValue()) {
                oRange.setDateValue(null);
                oRange.setSecondDateValue(null);
                oRange.setValue("");
            } else {
                this._setDefaultDates();
            }
        },

        DD_search: async function () {
            this.getBusyDialog()
            try {
                const aSelectedBranches = this.byId("id_DD_branch").getSelectedKeys();
                let aBranchesToUse = [];
                if (!aSelectedBranches || aSelectedBranches.length === 0) {
                    aBranchesToUse = this._aUserBranches || [];
                } else {
                    aBranchesToUse = this._aUserBranches.includes("ALL")
                        ? aSelectedBranches
                        : aSelectedBranches.filter(b =>
                            this._aUserBranches.includes(b)
                        );
                    if (aBranchesToUse.length === 0) {
                        sap.m.MessageToast.show(this.i18nModel.getText("Unauthorizedbranchselected"));
                        return;
                    }
                }
                const branchPayload = aBranchesToUse.includes("ALL") ? "" : aBranchesToUse.join(",");
                const oComponent = this.getOwnerComponent();
                const { UserID, Role, BranchCode } = oComponent.getModel("LoginModel").getData();
                const oDamageFilters = { BranchCode: branchPayload };
                if (Role === "Admin") {
                    oDamageFilters.Role = "Admin";
                    if (!aSelectedBranches?.length) {
                        const aMainBranches = oComponent.getModel("mainModel")?.getData();
                        if (Array.isArray(aMainBranches)) {
                            const sMainBranchCodes = aMainBranches
                                .flatMap(oBranch => oBranch?.BranchID || [])
                                .filter(sCode => aBranchesToUse.includes(sCode))
                                .join(",");
                            oDamageFilters.BranchCode = sMainBranchCodes || branchPayload;
                        }
                    }
                }
                const oRange = this.byId("id_DD_year");
                const oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
                    pattern: "yyyy-MM-dd"
                });
                let startDate = null;
                let endDate = null;
                if (oRange.getDateValue() && oRange.getSecondDateValue()) {
                    startDate = oDateFormat.format(oRange.getDateValue());
                    endDate = oDateFormat.format(oRange.getSecondDateValue());
                }
                let payload = {
                    BranchCode: branchPayload,
                    StartDate: startDate,
                    EndDate: endDate,
                    StartReturnDamageDate: "",
                    EndReturnDamageDate: ""
                };
                const oChartResponse = await this.ajaxCreateWithJQuery("HM_DamageChart", payload);
                console.log("HM_DamageChart FULL RESPONSE:", oChartResponse);
                const aCharts = oChartResponse?.data || [];

                const oType = aCharts.find(c => c.chart === "Type");
                const oStatus = aCharts.find(c => c.chart === "Status");
                const aTypeData = (oType?.data || []).map(d => ({ Type: d.name, Count: d.count }));
                const aStatusData = (oStatus?.data || []).map(d => ({ Status: d.name, Count: d.count }));

                console.log("STATUS MODEL:", aStatusData);

                const oDamageResponse = await this.ajaxReadWithJQuery("HM_Damage", oDamageFilters);
                const aDamages = Array.isArray(oDamageResponse?.data) ? oDamageResponse.data : [];
                const aInvoiceDamages = [];
                const mPropertyTotals = new Map();
                const mDailyTotals = new Map();
                const getCalendarDate = vDate => {
                    // Keep the API's calendar date without shifting it to the browser's time zone.
                    const sDate = typeof vDate === "string" ? vDate.slice(0, 10) : "";
                    return /^\d{4}-\d{2}-\d{2}$/.test(sDate) ? sDate : "";
                };
                const isWithinRange = sDate => !startDate || (sDate >= startDate && sDate <= endDate);
                const toHundredths = vAmount => {
                    const nAmount = Number(vAmount);
                    return Number.isFinite(nAmount) ? Math.round(nAmount * 100) : 0;
                };
                const addDamageTotals = (mTotals, sKey, oDamage) => {
                    const sCurrency = String(oDamage.Currency || "").trim().toUpperCase();
                    const oTotals = mTotals.get(sKey) || { Records: [], Costs: new Map() };
                    const oCosts = oTotals.Costs.get(sCurrency) || { TotalCost: 0, RecoverCost: 0 };
                    oCosts.TotalCost += toHundredths(oDamage.TotalCost);
                    oCosts.RecoverCost += toHundredths(oDamage.RecoverCost);
                    oTotals.Costs.set(sCurrency, oCosts);
                    oTotals.Records.push(oDamage);
                    mTotals.set(sKey, oTotals);
                };
                for (const oDamage of aDamages) {
                    if (!oDamage) continue;
                    const sInvoiceDate = getCalendarDate(oDamage.InvoiceDate);
                    if (!sInvoiceDate || !isWithinRange(sInvoiceDate)) continue;

                    aInvoiceDamages.push(oDamage);
                    if (oDamage.BranchCode) {
                        addDamageTotals(mPropertyTotals, oDamage.BranchCode, oDamage);
                    }
                    // Daily chart always groups by InvoiceDate, regardless of status.
                    addDamageTotals(mDailyTotals, sInvoiceDate, oDamage);
                }

                const formatCosts = (mCosts, sField) => Array.from(mCosts, ([sCurrency, oCosts]) =>
                    Formatter.formatCurrency(oCosts[sField] / 100, sCurrency)
                ).join("; ");
                const aBranches = this.getView().getModel("branchModel")?.getData() || [];
                const mPropertyNames = new Map(aBranches.filter(Boolean).map(oBranch => [oBranch.BranchID, oBranch.Name]));
                const aItemsData = Array.from(mPropertyTotals, ([sBranchCode, oTotals]) => ({
                    BranchCode: sBranchCode,
                    PropertyName: mPropertyNames.get(sBranchCode) || this.i18nModel.getText("missing"),
                    Count: oTotals.Records.length,
                    Records: oTotals.Records,
                    TotalCost: formatCosts(oTotals.Costs, "TotalCost"),
                    RecoverCost: formatCosts(oTotals.Costs, "RecoverCost")
                })).sort((a, b) => a.PropertyName.localeCompare(b.PropertyName));
                const aDailyData = Array.from(mDailyTotals.keys()).sort().map(sDate => {
                    const oTotals = mDailyTotals.get(sDate);
                    return {
                        Date: Formatter.formatDateString(sDate),
                        Count: oTotals.Records.length,
                        Records: oTotals.Records,
                        TotalCost: formatCosts(oTotals.Costs, "TotalCost"),
                        RecoverCost: formatCosts(oTotals.Costs, "RecoverCost")
                    };
                });
                this._oDamageDrilldown = { aInvoiceDamages, mPropertyNames, oAccess: { UserID, Role, BranchCode } };
                const oView = this.getView();
                oView.setModel(new JSONModel(aTypeData), "typeModel");
                oView.setModel(new JSONModel(aStatusData), "statusModel");
                oView.setModel(new JSONModel(aItemsData), "itemsModel");
                oView.setModel(new JSONModel({
                    data: aDailyData,
                    totalCount: aDailyData.reduce((iTotal, oDay) => iTotal + oDay.Count, 0)
                }), "dailyModel");
                const aPropertyPalette = _getDamageChartPalette(aItemsData.length);
                const aDailyPalette = _getDamageChartPalette(aDailyData.length);
                oView.setModel(new JSONModel({
                    propertyRules: this._buildDamageColorRules(aItemsData, this.i18nModel.getText("propertyName"), "BranchCode", "PropertyName", aPropertyPalette),
                    dailyRules: this._buildDamageColorRules(aDailyData, this.i18nModel.getText("date"), "Date", "Date", aDailyPalette),
                    propertyPalette: aPropertyPalette,
                    dailyPalette: aDailyPalette
                }), "chartColorModel");
                // Re-apply feeds after the chart data has rendered so categorical
                // bars/labels stay aligned on first load.
                const oChartTypes = oView.getModel("chartTypeModel");
                this._updateDamageChartFeeds("idPropertyDamageChart", oChartTypes.getProperty("/monthly"), "propertyName");
                this._updateDamageChartFeeds("idDailyDamageChart", oChartTypes.getProperty("/daily"), "date");
                this._updateDistributionChartFeeds("idStatusChart", oChartTypes.getProperty("/status"), "Total Records", "Status");
                this._updateDistributionChartFeeds("idTypeDamageChart", oChartTypes.getProperty("/payment"), "Total Records", "Type");
            } catch (err) {
                sap.m.MessageToast.show(this.i18nModel.getText("Dashboardloadfailed"));
            } finally {
                this.closeBusyDialog()
            }
        },

        onDamageChartSelect: async function (oEvent, sChart) {
            const oDrilldown = this._oDamageDrilldown;
            const oChart = oEvent.getSource();
            const sDimension = oChart.getDataset()?.getDimensions()[0]?.getName();
            const vSelected = oEvent.getParameter("data")?.[0]?.data?.[sDimension];
            if (!oDrilldown || vSelected == null || vSelected === "") return;

            const oView = this.getView();
            let sSelection = String(vSelected);
            let aRecords = [];
            if (sChart === "property") {
                const aProperties = oView.getModel("itemsModel").getData();
                const aSameName = aProperties.filter(oProperty => oProperty.PropertyName === sSelection);
                const oProperty = aProperties.find(oProperty => String(oProperty.BranchCode) === sSelection) ||
                    (aSameName.length === 1 ? aSameName[0] : null);
                aRecords = oProperty?.Records || [];
                sSelection = oProperty?.PropertyName || sSelection;
            } else if (sChart === "daily") {
                const aDays = oView.getModel("dailyModel").getProperty("/data");
                aRecords = aDays.find(oDay => oDay.Date === sSelection)?.Records || [];
            } else if (sChart === "status") {
                aRecords = oDrilldown.aInvoiceDamages.filter(oDamage => oDamage.Status === sSelection);
            }

            const formatRows = aDamages => aDamages.map(oDamage => ({
                ...oDamage,
                BranchName: oDamage.BranchName || oDrilldown.mPropertyNames.get(oDamage.BranchCode) || oDamage.BranchCode
            }));
            let oDialogModel;
            try {
                if (!this._pDamageChartDetails) {
                    this._pDamageChartDetails = this.loadFragment({
                        name: "sap.ui.com.project1.fragment.DamageChartDetails"
                    }).catch(oError => {
                        this._pDamageChartDetails = null;
                        throw oError;
                    });
                }
                const oDialog = await this._pDamageChartDetails;
                oChart.vizSelection([], { clearSelection: true });
                if (oDrilldown !== this._oDamageDrilldown) return;

                oDialogModel = new JSONModel({
                    selection: sSelection,
                    rows: formatRows(aRecords),
                    noDataText: ""
                });
                oDialog.setModel(oDialogModel, "damageDrilldown");
                oDialog.open();

                if (sChart === "type") {
                    if (!oDrilldown.pTypeRows) {
                        this.getBusyDialog();
                        oDrilldown.pTypeRows = this._loadDamageTypeRows(oDrilldown.aInvoiceDamages)
                            .catch(oError => {
                                oDrilldown.pTypeRows = null;
                                throw oError;
                            })
                            .finally(() => this.closeBusyDialog());
                    }
                    const mTypeRows = await oDrilldown.pTypeRows;
                    oDialogModel.setProperty("/rows", formatRows(mTypeRows.get(sSelection) || []));
                }
            } catch (oError) {
                const sMessage = this.i18nModel.getText("commonErrorMessage");
                if (oDialogModel) {
                    oDialogModel.setProperty("/noDataText", sMessage);
                } else {
                    oChart.vizSelection([], { clearSelection: true });
                    MessageToast.show(sMessage);
                }
            }
        },

        _loadDamageTypeRows: async function (aDamages) {
            const mDamageById = new Map(aDamages.filter(oDamage => oDamage.DamageID)
                .map(oDamage => [String(oDamage.DamageID), oDamage]));
            const mTypeRows = new Map();
            if (!mDamageById.size) return mTypeRows;

            const oResponse = await this.ajaxReadWithJQuery("HM_DamageItem", {
                DamageID: Array.from(mDamageById.keys()).join(",")
            });
            const aDetails = Array.isArray(oResponse?.data) ? oResponse.data : [oResponse?.data];
            const mTypesByDamageId = new Map();
            for (const oDetails of aDetails) {
                if (!Array.isArray(oDetails?.HM_DamageItem)) {
                    throw new Error("Damage items were not returned");
                }
                const vHeaderId = oDetails.HM_Damage?.length === 1 ? oDetails.HM_Damage[0]?.DamageID : undefined;
                for (const oItem of oDetails.HM_DamageItem) {
                    if (!oItem?.Type) continue;
                    const sDamageId = String(oItem.DamageID || vHeaderId || "");
                    if (!mDamageById.has(sDamageId)) continue;
                    const oTypes = mTypesByDamageId.get(sDamageId) || new Set();
                    oTypes.add(oItem.Type);
                    mTypesByDamageId.set(sDamageId, oTypes);
                }
            }

            for (const [sDamageId, oDamage] of mDamageById) {
                for (const sType of mTypesByDamageId.get(sDamageId) || []) {
                    const aRows = mTypeRows.get(sType) || [];
                    aRows.push(oDamage);
                    mTypeRows.set(sType, aRows);
                }
            }
            return mTypeRows;
        },

        getDamageGroupHeader: function (oGroup) {
            if (oGroup && oGroup.key) {
                const oBundle = this.getView().getModel("i18n").getResourceBundle();
                const mStatusKeys = {
                    "Damage Raised": "damageRaised",
                    "Damage Claimed": "damageClaimed_fe51"
                };
                const sKey = mStatusKeys[oGroup.key];
                if (sKey) {
                    oGroup = { key: oBundle.getText(sKey) };
                }
            }
            return this.getStyledGroupHeader(oGroup);
        },

        onCloseDamageChartDetails: function () {
            this.byId("damageChartDetailsDialog").close();
        },

        onDamageChartRowPress: function (oEvent) {
            const sDamageID = oEvent.getSource().getBindingContext("damageDrilldown")?.getProperty("DamageID");
            if (!sDamageID) return;
            this.onCloseDamageChartDetails();
            this.getRouter().navTo("RouteDamageDetails", {
                // Mark the origin without changing the existing Damage Details route.
                sPath: `DamageDashboard:${encodeURIComponent(this._fromRoute || "TilePage")}:${encodeURIComponent(sDamageID)}`
            });
        },

        _setDefaultDates: function () {
            const today = new Date();
            const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
            const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);

            const oYearRange = this.byId("id_DD_year");
            oYearRange.setDateValue(firstDay);
            oYearRange.setSecondDateValue(lastDay);
        },

        _updateDistributionChartFeeds: function (sChartId, sChartType, sMeasure, sDimension) {
            const oChart = this.byId(sChartId);
            if (!oChart) {
                return;
            }
            // Pie charts need size/color; cartesian charts need valueAxis/categoryAxis.
            const bPie = sChartType === "pie";
            // Keep the legend hidden on first render and after every type switch.
            oChart.setVizProperties({ legend: { visible: false } });
            oChart.destroyFeeds();
            oChart.addFeed(new FeedItem({
                uid: bPie ? "size" : "valueAxis",
                type: "Measure",
                values: [sMeasure]
            }));
            if (!bPie) {
                // Cartesian charts use only categoryAxis; bar colors come from the
                // dataPointStyle rules so bars stay centered under their labels.
                oChart.addFeed(new FeedItem({
                    uid: "categoryAxis",
                    type: "Dimension",
                    values: [sDimension]
                }));
                return;
            }
            oChart.addFeed(new FeedItem({
                uid: "color",
                type: "Dimension",
                values: [sDimension]
            }));
        },

        _updateDamageChartFeeds: function (sChartId, sChartType, sDimensionKey) {
            const oChart = this.byId(sChartId);
            if (!oChart) {
                return;
            }
            const oBundle = this.getView().getModel("i18n").getResourceBundle();
            // Pie charts need size/color feeds (color also drives the legend).
            const bPie = sChartType === "pie";
            // Keep the legend hidden on first render and after every type switch.
            oChart.setVizProperties({ legend: { visible: false } });
            oChart.destroyFeeds();
            oChart.addFeed(new FeedItem({
                uid: bPie ? "size" : "valueAxis",
                type: "Measure",
                values: [oBundle.getText("DamageCount")]
            }));
            oChart.addFeed(new FeedItem({
                uid: bPie ? "color" : "categoryAxis",
                type: "Dimension",
                values: [oBundle.getText(sDimensionKey)]
            }));
        },

        onColumnChart: function () {
            this._updateDamageChartFeeds("idPropertyDamageChart", "column", "propertyName");
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "column");
        },

        onBarChart: function () {
            this._updateDamageChartFeeds("idPropertyDamageChart", "bar", "propertyName");
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "bar");
        },

        onLineChart: function () {
            this._updateDamageChartFeeds("idPropertyDamageChart", "line", "propertyName");
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "line");
        },

        onPieChart: function () {
            this._updateDamageChartFeeds("idPropertyDamageChart", "pie", "propertyName");
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "pie");
        },

        ondayColumnChart: function () {
            this._updateDamageChartFeeds("idDailyDamageChart", "column", "date");
            this.getView().getModel("chartTypeModel").setProperty("/daily", "column");
        },

        ondayBarChart: function () {
            this._updateDamageChartFeeds("idDailyDamageChart", "bar", "date");
            this.getView().getModel("chartTypeModel").setProperty("/daily", "bar");
        },

        ondayLineChart: function () {
            this._updateDamageChartFeeds("idDailyDamageChart", "line", "date");
            this.getView().getModel("chartTypeModel").setProperty("/daily", "line");
        },

        ondayPieChart: function () {
            this._updateDamageChartFeeds("idDailyDamageChart", "pie", "date");
            this.getView().getModel("chartTypeModel").setProperty("/daily", "pie");
        },

        onStatusColumnChart: function () {
            this._updateDistributionChartFeeds("idStatusChart", "stacked_column", "Total Records", "Status");
            this.getView().getModel("chartTypeModel").setProperty("/status", "stacked_column");
        },

        onStatusBarChart: function () {
            this._updateDistributionChartFeeds("idStatusChart", "stacked_bar", "Total Records", "Status");
            this.getView().getModel("chartTypeModel").setProperty("/status", "stacked_bar");
        },

        onStatusLineChart: function () {
            this._updateDistributionChartFeeds("idStatusChart", "line", "Total Records", "Status");
            this.getView().getModel("chartTypeModel").setProperty("/status", "line");
        },

        onStatusPieChart: function () {
            this._updateDistributionChartFeeds("idStatusChart", "pie", "Total Records", "Status");
            this.getView().getModel("chartTypeModel").setProperty("/status", "pie");
        },

        onPayColumnChart: function () {
            this._updateDistributionChartFeeds("idTypeDamageChart", "stacked_column", "Total Records", "Type");
            this.getView().getModel("chartTypeModel").setProperty("/payment", "stacked_column");
        },

        onPayBarChart: function () {
            this._updateDistributionChartFeeds("idTypeDamageChart", "stacked_bar", "Total Records", "Type");
            this.getView().getModel("chartTypeModel").setProperty("/payment", "stacked_bar");
        },

        onPayLineChart: function () {
            this._updateDistributionChartFeeds("idTypeDamageChart", "line", "Total Records", "Type");
            this.getView().getModel("chartTypeModel").setProperty("/payment", "line");
        },

        onPayPieChart: function () {
            this._updateDistributionChartFeeds("idTypeDamageChart", "pie", "Total Records", "Type");
            this.getView().getModel("chartTypeModel").setProperty("/payment", "pie");
        },

        onHome: function () {
            this.CommonLogoutFunction();
        },

        onNavBack: function () {
            if(this._fromRoute==="Damage"){
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteDamage",{
                sPath:"TilePage"
            });
            }else{
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("TilePage");
            }
        },
    })
})
