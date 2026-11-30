sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/ui/core/Fragment",
    "sap/viz/ui5/controls/VizTooltip",
    "../model/formatter"
], function (BaseController, JSONModel, MessageToast, Fragment, VizTooltip, Formatter) {
    "use strict";
    return BaseController.extend("sap.ui.com.project1.controller.DamageDashboard", {
        Formatter: Formatter,
        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteDamageDashboard").attachMatched(this._onRouteMatched, this);
            this.getView().setModel(new sap.ui.model.json.JSONModel({ monthly: "column", daily: "column", status: "column", payment: "column" }), "chartTypeModel");
            this._connectDamageTooltip("idPropertyDamageChart");
            this._connectDamageTooltip("idDailyDamageChart");
        },

        _connectDamageTooltip: function (sChartId) {
            const oChart = this.byId(sChartId);
            oChart.getDataset().setContext(["TotalCost", "RecoverCost"]);
            const oTooltip = new VizTooltip({ formatString: "0" });
            this.getView().addDependent(oTooltip);
            oTooltip.connect(oChart.getVizUid());
            oTooltip.addStyleClass("damageCostTooltip");
        },

        _onRouteMatched: async function () {
            this.getBusyDialog()
            try {
                var LoginFUnction = await this.commonLoginFunction("ManageDamage");
                if (!LoginFUnction) return;
                this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
                this._ViewDatePickersReadOnly(["id_DD_year", "id_DD_Date"], this.getView());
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
            const today = new Date();
            const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
            const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);
            const oYearRange = this.byId("id_DD_year");
            oYearRange.setDateValue(firstDay);
            oYearRange.setSecondDateValue(lastDay);
            const oMonthPicker = this.byId("id_DD_Date");
            oMonthPicker.setDateValue(firstDay);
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
                const oDamageFilters = { BranchCode: branchPayload };
                if (oComponent.getModel("LoginModel").getProperty("/Role") === "Admin") {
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
                const oMonth = this.byId("id_DD_Date").getDateValue() || new Date();
                const iYear = oMonth.getFullYear();
                const iMonth = oMonth.getMonth();
                const sDailyStart = oDateFormat.format(new Date(iYear, iMonth, 1));
                const sDailyEnd = oDateFormat.format(new Date(iYear, iMonth + 1, 0));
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

                this.getView().setModel(new JSONModel(aTypeData), "typeModel");
                this.getView().setModel(new JSONModel(aStatusData), "statusModel");
                console.log("STATUS MODEL:", aStatusData);

                const oDamageResponse = await this.ajaxReadWithJQuery("HM_Damage", oDamageFilters);
                const aDamages = Array.isArray(oDamageResponse?.data) ? oDamageResponse.data : [];
                const mPropertyTotals = new Map();
                const mDailyTotals = new Map();
                const getCalendarDate = vDate => {
                    // Keep the API's calendar date without shifting it to the browser's time zone.
                    const sDate = typeof vDate === "string" ? vDate.slice(0, 10) : "";
                    return /^\d{4}-\d{2}-\d{2}$/.test(sDate) ? sDate : "";
                };
                const toHundredths = vAmount => {
                    const nAmount = Number(vAmount);
                    return Number.isFinite(nAmount) ? Math.round(nAmount * 100) : 0;
                };
                const addDamageTotals = (mTotals, sKey, oDamage) => {
                    const sCurrency = String(oDamage.Currency || "").trim().toUpperCase();
                    const oTotals = mTotals.get(sKey) || { Count: 0, Costs: new Map() };
                    const oCosts = oTotals.Costs.get(sCurrency) || { TotalCost: 0, RecoverCost: 0 };
                    oCosts.TotalCost += toHundredths(oDamage.TotalCost);
                    oCosts.RecoverCost += toHundredths(oDamage.RecoverCost);
                    oTotals.Costs.set(sCurrency, oCosts);
                    oTotals.Count++;
                    mTotals.set(sKey, oTotals);
                };
                for (const oDamage of aDamages) {
                    const sBranchCode = oDamage?.BranchCode;
                    const sInvoiceDate = getCalendarDate(oDamage?.InvoiceDate);
                    if (sBranchCode && (!startDate || (sInvoiceDate >= startDate && sInvoiceDate <= endDate))) {
                        addDamageTotals(mPropertyTotals, sBranchCode, oDamage);
                    }

                    const sStatus = oDamage?.Status;
                    if (sStatus !== "Damage Raised" && sStatus !== "Damage Claimed") continue;

                    const sDate = sStatus === "Damage Claimed" ? getCalendarDate(oDamage.ReturnDamageDate) : sInvoiceDate;
                    if (!sDate || sDate < sDailyStart || sDate > sDailyEnd) continue;

                    addDamageTotals(mDailyTotals, sDate, oDamage);
                }

                const formatCosts = (mCosts, sField) => Array.from(mCosts, ([sCurrency, oCosts]) =>
                    Formatter.formatCurrency(oCosts[sField] / 100, sCurrency)
                ).join("; ");
                const aBranches = this.getView().getModel("branchModel")?.getData() || [];
                const mPropertyNames = new Map(aBranches.filter(Boolean).map(oBranch => [oBranch.BranchID, oBranch.Name]));
                const aItemsData = Array.from(mPropertyTotals, ([sBranchCode, oTotals]) => ({
                    BranchCode: sBranchCode,
                    PropertyName: mPropertyNames.get(sBranchCode) || this.i18nModel.getText("missing"),
                    Count: oTotals.Count,
                    TotalCost: formatCosts(oTotals.Costs, "TotalCost"),
                    RecoverCost: formatCosts(oTotals.Costs, "RecoverCost")
                })).sort((a, b) => a.PropertyName.localeCompare(b.PropertyName));
                this.getView().setModel(new JSONModel(aItemsData), "itemsModel");

                const aDailyData = Array.from(mDailyTotals.keys()).sort().map(sDate => {
                    const oTotals = mDailyTotals.get(sDate);
                    return {
                        Date: Formatter.formatDateString(sDate),
                        Count: oTotals.Count,
                        TotalCost: formatCosts(oTotals.Costs, "TotalCost"),
                        RecoverCost: formatCosts(oTotals.Costs, "RecoverCost")
                    };
                });
                this.getView().setModel(new JSONModel({
                    data: aDailyData,
                    totalCount: aDailyData.reduce((iTotal, oDay) => iTotal + oDay.Count, 0)
                }), "dailyModel");
            } catch (err) {
                sap.m.MessageToast.show(this.i18nModel.getText("Dashboardloadfailed"));
            } finally {
                this.closeBusyDialog()
            }
        },

        _setDefaultDates: function () {
            const oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
                pattern: "yyyy-MM-dd"
            });

            const today = new Date();
            const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
            const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);

            // Set Year filter
            const oYearRange = this.byId("id_DD_year");
            oYearRange.setDateValue(firstDay);
            oYearRange.setSecondDateValue(lastDay);

            // Set Date filter
            const oDateRange = this.byId("id_DD_Date");
            oDateRange.setDateValue(firstDay);
        },

        onColumnChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "column");
        },

        onBarChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "bar");
        },

        onLineChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "line");
        },

        onPieChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/monthly", "pie");
        },

        ondayColumnChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/daily", "column");
        },

        ondayBarChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/daily", "bar");
        },

        ondayLineChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/daily", "line");
        },

        onStatusColumnChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/status", "column");
        },

        onStatusBarChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/status", "bar");
        },

        onStatusLineChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/status", "line");
        },

        onStatusPieChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/status", "pie");
        },

        onPayColumnChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/payment", "column");
        },

        onPayBarChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/payment", "bar");
        },

        onPayLineChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/payment", "line");
        },

        onPayPieChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/payment", "pie");
        },

        onHome: function () {
            this.CommonLogoutFunction();
        },

        onNavBack: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("TilePage");
        },
    })
})
