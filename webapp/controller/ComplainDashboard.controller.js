sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/ui/core/Fragment",
    "../model/formatter",
    "sap/viz/ui5/controls/common/feeds/FeedItem"
], function (BaseController, JSONModel, MessageToast, Fragment, formatter, FeedItem) {
    "use strict";
    const COMPLAINT_CHART_COLORS = [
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
    const _getComplaintChartPalette = function (iCount) {
        const iSize = Math.max(iCount || 0, COMPLAINT_CHART_COLORS.length);
        const aColors = COMPLAINT_CHART_COLORS.slice(0, Math.min(iSize, COMPLAINT_CHART_COLORS.length));
        for (let i = COMPLAINT_CHART_COLORS.length; i < iSize; i++) {
            const nHue = (210 + i * 137.508) % 360;
            const nSaturation = i % 2 === 0 ? 68 : 58;
            const nLightness = i % 3 === 0 ? 38 : 46;
            aColors.push(_hslToHex(nHue, nSaturation, nLightness));
        }
        return aColors;
    };

    const INITIAL_CHART_TYPES = {
        propertyType: "column",
        monthlyType: "pie",
        DailyType: "line",
        yearlyType: "bar"

    };
    return BaseController.extend("sap.ui.com.project1.controller.ComplainDashboard", {
        Formatter: formatter,

        _oGroupedInvoices: {},
        _aCurrentFilteredData: [],
        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteComplainDashboard").attachMatched(this._onRouteMatched, this);
            const oChartData = {
                propertyWiseComplaints: [],
                statusCounts: [],
                complaintTypeValue: [],
                monthlyValue: [],
                yearlyTrend: [],
                paymentBreakdown: [],
                dailyValue: [],
                dailyTotalCount: 0
            };
            this.getView().setModel(new JSONModel(oChartData), "chartData");
            this.getView().setModel(new JSONModel(INITIAL_CHART_TYPES), "ComplaintChartModel");
            this.getView().setModel(new JSONModel({
                propertyRules: [],
                dailyRules: [],
                propertyPalette: _getComplaintChartPalette(0),
                dailyPalette: _getComplaintChartPalette(0)
            }), "chartColorModel");
        },
        onNavBack: function () {
            if (this.sPath === "Complaindetails") {
                var oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteComplaintDetails",{sPath:"TilePage"});
            } else {
                var oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("TilePage", {}, true);
            }
        },

        _onRouteMatched: async function (oEvent) {
            this.getBusyDialog()
            this.sPath = oEvent.getParameter("arguments").sPath;
            var LoginFunction = await this.commonLoginFunction("ComplainDashboard");
            if (!LoginFunction) return;
            this._ViewDatePickersReadOnly(["CD_branchFilter", "CD_complain_Date", "CD_statusFilter"], this.getView());
            this.Loginmodel = this.getOwnerComponent().getModel("LoginModel").getData()
            const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            if (oLoginModel) {
                this._oLoggedInUser = oLoginModel.getData();
            } else {
                this._oLoggedInUser = {};
            }
            this.onClearAndSearch("CD_FilterBar");
            await this._loadBranchCode();
            this._buildBranchMap();
            this._setCurrentMonthDateRange();
            //this._setCurrentMonthYear(); 
            this.readComplainData();
            //    this.ReadEmpData()
            this.getView().getModel("ComplaintChartModel").setData(JSON.parse(JSON.stringify(INITIAL_CHART_TYPES)));
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
            this.getView().getModel("LoginModel").setProperty("/HeaderName", this.i18nModel.getText("hostelDashboard"));

            var oVizFrame = this.getView().byId("CD_propertyComplaintChart");
            if (oVizFrame) {
                this._updatePropertyChartFeeds(
                    "CD_propertyComplaintChart",
                    this.getView().getModel("ComplaintChartModel").getProperty("/propertyType")
                );

                oVizFrame.vizSelection([], { clearSelection: true });
                oVizFrame.setVizProperties({
                    legend: {
                        visible: false,
                        position: sap.ui.Device.system.phone ? "left" : "right"
                    }
                });
            }

            const oDailyChart = this.getView().byId("CD_Monthlyid");
            if (oDailyChart) {
                this._updateDailyChartFeeds(
                    "CD_Monthlyid",
                    this.getView().getModel("ComplaintChartModel").getProperty("/monthlyType")
                );
            }

            const oStatusChart = this.getView().byId("DailyChartMonthly");
            if (oStatusChart) {
                this._updateStatusChartFeeds(
                    "DailyChartMonthly",
                    this.getView().getModel("ComplaintChartModel").getProperty("/DailyType")
                );
                oStatusChart.vizSelection([], { clearSelection: true });
            }

            const oTypeChart = this.getView().byId("CD_lineChartYearly");
            if (oTypeChart) {
                this._updateTypeChartFeeds(
                    "CD_lineChartYearly",
                    this.getView().getModel("ComplaintChartModel").getProperty("/yearlyType")
                );
                oTypeChart.vizSelection([], { clearSelection: true });
            }
        },
      _setCurrentMonthDateRange: function () {
            const oRange = this.byId("CD_complain_Date");
            const oToday = new Date();
            const iYear = oToday.getFullYear();
            const iMonth = oToday.getMonth();

            oRange.setMinDate(null);
            oRange.setMaxDate(null);

            oRange.setDateValue(new Date(iYear, iMonth, 1));
            oRange.setSecondDateValue(new Date(iYear, iMonth + 1, 0));
            oRange.setValueState("None");
        },
//         _setCurrentMonthYear: function () {

//     const oMonthPicker = this.byId("CD_complain_Permonth");

//     const today = new Date();

//     const month = String(today.getMonth() + 1).padStart(2, "0");
//     const year = today.getFullYear();

//     const value = month + "/" + year;

//     oMonthPicker.setValue(value);
// },
// onMonthChange: function (oEvent) {

//     const oDate = oEvent.getSource().getDateValue();

//     if (!oDate) {
//         this._selectedMonth = null;
//         return;
//     }

//     this._selectedMonth = {
//         year: oDate.getFullYear(),
//         month: oDate.getMonth()
//     };

// },

        _loadBranchCode: async function () {
            try {
                const oExistingModel = this.Loginmodel;
                const omainModel = this.getOwnerComponent().getModel("mainModel")?.getData() || [];

                let aBranchCodes = "";

                if (Array.isArray(omainModel) && omainModel.length) {
                    aBranchCodes = omainModel.map(item => item.BranchID).flat().filter(Boolean).join(",");
                } else if (oExistingModel.BranchCode) {
                    aBranchCodes = oExistingModel.BranchCode;
                }

                let filters = {};

                if (oExistingModel.Role === "Admin" && aBranchCodes) {
                    filters.BranchID = aBranchCodes;
                }
                if (oExistingModel.Role === "Admin") {
                    filters.BranchID = aBranchCodes;
                    filters.Role = "Admin";
                } else if (oExistingModel.Role === "SuperAdmin") {
                    filters.BranchID = "";
                }
                else {
                    filters.BranchID = aBranchCodes;
                }

                const oView = this.getView();
                const oResponse = await this.ajaxReadWithJQuery("HM_BranchData", filters);
                const aBranches = Array.isArray(oResponse?.data) ? oResponse.data : (oResponse?.data ? [oResponse.data] : []);
                const oBranchModel = new sap.ui.model.json.JSONModel(aBranches);
                oView.setModel(oBranchModel, "Branchmodel");

                // Store allowed branches for filtering
                this._allowedBranches = aBranches
                    .map(item => item.BranchID)
                    .join(",");

            } catch (err) {
                console.error("Error while loading branch data:", err);
            }
        },

        _buildBranchMap: function () {
            const aBranches = this.getView().getModel("Branchmodel").getData() || [];
            this._branchMap = {};

            aBranches.forEach(b => {
                this._branchMap[b.BranchID] = b.Name;
            });
        },

        readComplainData: async function () {
            try {
                this.getBusyDialog()

                // Prepare filters based on role
                let ComplaintFilters = {};

                // If user is not SuperAdmin, filter by allowed branches
                if (this._oLoggedInUser?.Role !== "SuperAdmin" && this._allowedBranches) {
                    ComplaintFilters.BranchCode = this._allowedBranches;


                    // If user is Admin with specific role
                    if (this._oLoggedInUser?.Role === "Admin") {
                        ComplaintFilters.Role = "Admin";
                    }
                }

                const oData = await this.ajaxReadWithJQuery("HM_Complaint", ComplaintFilters);

                this.rawComplainData = Array.isArray(oData?.commentData)
                    ? oData.commentData
                    : [];

                // Build AssignedBy list (NO blanks, NO duplicates)
                const aAssignedBy = Array.from(
                    new Set(
                        this.rawComplainData
                            .map(item => item.AssignedBy)
                            .filter(v => v && v.trim() !== "")
                    )
                ).map(name => ({
                    AssignedBy: name
                }));

                // Create model ONLY for Assigned Staff filter
                const oAssignedStaffModel = new JSONModel(aAssignedBy);

                // Set model to view
                this.getView().setModel(oAssignedStaffModel, "AssignedStaffModel");

                // Keep complaint model if needed elsewhere
                this.getView().setModel(
                    new JSONModel(this.rawComplainData),
                    "ComplaintModel"
                );

                // Initial load only: apply the current month set on route match
                this.onFilterChange();
            } catch (error) {
                this.closeBusyDialog()
                MessageToast.show(error.message || this.i18nModel.getText("technicalError"));
                
            }
        },
        onHome: function () {
            this.CommonLogoutFunction();
        },
        _updateAssignedStaffByBranch: function (aFilteredByBranchData) {

            // Extract AssignedBy only from branch-filtered data
            const aAssignedBy = Array.from(
                new Set(
                    aFilteredByBranchData
                        .map(item => item.AssignedBy)
                        .filter(v => v && v.trim() !== "")
                )
            ).map(name => ({
                AssignedBy: name
            }));

            // Update model
            const oAssignedStaffModel = new JSONModel(aAssignedBy);
            this.getView().setModel(oAssignedStaffModel, "AssignedStaffModel");

            // Reset selection if current value is no longer valid
            const oCombo = this.byId("CD_assignedStaffFilter");
            if (!oCombo) {
                return;
            }
            const sSelectedKey = oCombo.getSelectedKey();

            if (sSelectedKey && !aAssignedBy.some(e => e.AssignedBy === sSelectedKey)) {
                oCombo.setSelectedKey("");
            }
        },
        onFilterChange: function () {
            if (!this.rawComplainData || this._bClearingFilters) {
                return;
            }

            this.getBusyDialog();

            setTimeout(() => {
                try {
                    const aSelectedBranches = this.byId("CD_branchFilter").getSelectedKeys();
                    const sSelectedStatus = this.byId("CD_statusFilter").getSelectedKey();
                    const sAssignedBy = this.byId("CD_assignedStaffFilter")?.getSelectedKey();

                    const oDateRange = this.byId("CD_complain_Date");
                    const dFrom = oDateRange.getDateValue();
                    const dTo = oDateRange.getSecondDateValue();

                    // Go searches with the current filter values only. A fully empty
                    // range means "no date restriction" (same as the damage dashboard).
                    const bHasFrom = !!dFrom;
                    const bHasTo = !!dTo;

                    if ((bHasFrom && !bHasTo) || (!bHasFrom && bHasTo) || (bHasFrom && bHasTo && dFrom > dTo)) {
                        oDateRange.setValueState("Error");
                        oDateRange.setValueStateText("Select a valid start and end date.");
                        return;
                    }

                    oDateRange.setValueState("None");
                    oDateRange.setValueStateText("");

                    const dStart = bHasFrom ? new Date(dFrom) : null;
                    const dEnd = bHasTo ? new Date(dTo) : null;
                    if (dStart) {
                        dStart.setHours(0, 0, 0, 0);
                    }
                    if (dEnd) {
                        dEnd.setHours(23, 59, 59, 999);
                    }

                    const aFilteredData = this.rawComplainData.filter(item => {
                        if (aSelectedBranches.length > 0 &&
                            !aSelectedBranches.includes(String(item.BranchCode))) {
                            return false;
                        }

                        if (sSelectedStatus && item.Status !== sSelectedStatus) {
                            return false;
                        }

                        if (sAssignedBy && item.AssignedBy !== sAssignedBy) {
                            return false;
                        }

                        const dItemDate = this._getComplaintDate(item);
                        return dItemDate !== null &&
                            (!dStart || dItemDate >= dStart) &&
                            (!dEnd || dItemDate <= dEnd);
                    });

                    aFilteredData.forEach(item => {
                        item.BranchName =
                            (this._branchMap && this._branchMap[item.BranchCode]) ||
                            item.BranchCode ||
                            "Unknown";
                    });

                    this._aCurrentFilteredData = aFilteredData;
                    this._aggregateAndSetAllChartData(aFilteredData, dStart, dEnd);
                } catch (error) {
                    MessageToast.show(this.i18nModel.getText("commonErrorMessage"));
                } finally {
                    this.closeBusyDialog();
                }
            }, 0);
        },
        _parseComplaintDateValue: function (vDate) {
            if (!vDate) {
                return null;
            }

            if (typeof vDate === "string" && vDate.indexOf("1899") !== -1) {
                return null;
            }

            const aParts = typeof vDate === "string" &&
                /^(\d{4})-(\d{2})-(\d{2})/.exec(vDate);

            const dDate = aParts
                ? new Date(Number(aParts[1]), Number(aParts[2]) - 1, Number(aParts[3]))
                : new Date(vDate);

            return Number.isNaN(dDate.getTime()) ? null : dDate;
        },

        _toDateKey: function (dDate) {
            return dDate.getFullYear() + "-" +
                String(dDate.getMonth() + 1).padStart(2, "0") + "-" +
                String(dDate.getDate()).padStart(2, "0");
        },

        _formatDayLabel: function (dDate) {
            return String(dDate.getDate()).padStart(2, "0") + "/" +
                String(dDate.getMonth() + 1).padStart(2, "0") + "/" +
                dDate.getFullYear();
        },

        _getComplaintDate: function (item) {
            return this._parseComplaintDateValue(item.ComplaintRaisedDate || item.InvoiceDate);
        },
        onBranchChange: function () {
            if (!this.rawComplainData) return;
            const aSelectedBranches = this.byId("CD_branchFilter").getSelectedKeys();

            // Filter ONLY by branch
            const aBranchFilteredData = this.rawComplainData.filter(item =>
                aSelectedBranches.length === 0 ||
                aSelectedBranches.includes(item.BranchCode)
            );

            // Branch selection only refreshes the Assigned Staff options.
            // Charts are re-filtered only when Go is pressed.
            this._updateAssignedStaffByBranch(aBranchFilteredData);
        },


  _prepareDailyStatusData: function (aData, dFrom, dTo) {

    const aStatuses = ["Pending", "In Progress", "Resolved"];

    const dStart = dFrom ? new Date(dFrom) : null;
    const dEnd = dTo ? new Date(dTo) : null;

    if (dStart) {
        dStart.setHours(0, 0, 0, 0);
    }
    if (dEnd) {
        dEnd.setHours(23, 59, 59, 999);
    }

    const mDays = new Map();

    (aData || []).forEach(item => {

        const sStatus = item.Status;

        if (!aStatuses.includes(sStatus)) {
            return;
        }

        // Daily chart counts every complaint by its complaint (raised) date only
        const dItemDate = this._getComplaintDate(item);

        if (!dItemDate) {
            return;
        }

        // Keep only the days inside the selected date range
        if (dStart && dItemDate < dStart) {
            return;
        }
        if (dEnd && dItemDate > dEnd) {
            return;
        }

        const sDateKey = this._toDateKey(dItemDate);

        if (!mDays.has(sDateKey)) {
            const oRow = {
                date: sDateKey,
                day: this._formatDayLabel(dItemDate)
            };
            aStatuses.forEach(status => {
                oRow[status] = 0;
            });
            mDays.set(sDateKey, oRow);
        }

        mDays.get(sDateKey)[sStatus]++;
    });

    // Only days with complaints are shown, ordered chronologically
    const aDailyData = Array.from(mDays.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(oRow => {
            oRow.Total = aStatuses.reduce(
                (iTotal, sStatus) => iTotal + (oRow[sStatus] || 0),
                0
            );
            return oRow;
        });

    // 🔹 Dynamic width calculation
    const chartWidth = aDailyData.length * 70; // 70px per day

    const oChartModel = this.getView().getModel("chartData");

    if (oChartModel) {
        oChartModel.setProperty("/dailyChartWidth", chartWidth + "px");
    }

    return {
        dailyValue: aDailyData,
        statuses: aStatuses
    };
}  
        ,
    _prepareStatusCountData: function (aFilteredData) {
        const aStatuses = ["Pending", "In Progress", "Resolved"];

        const mStatusCount = new Map();

        (aFilteredData || []).forEach(item => {
            const sStatus = item.Status;
            if (!aStatuses.includes(sStatus)) {
                return;
            }
            mStatusCount.set(sStatus, (mStatusCount.get(sStatus) || 0) + 1);
        });

        return aStatuses.map(sStatus => ({
            Status: sStatus,
            Count: mStatusCount.get(sStatus) || 0
        }));
    },

    _prepareMonthlyStatusData: function (aFilteredData) {

            const oMonthMap = {};
            const aStatuses = new Set(["Pending", "In Progress", "Resolved"]);

            aFilteredData.forEach(item => {
                if (!item.ComplaintRaisedDate) return;

                const d = this._getComplaintDate(item);
                if (!d || !aStatuses.has(item.Status)) {
                    return;
                }

                const monthKey = d.toLocaleString("en-US", { month: "short", year: "numeric" });
                const status = item.Status;

                aStatuses.add(status);

                if (!oMonthMap[monthKey]) {
                    oMonthMap[monthKey] = {
                        Month: monthKey
                    };
                }

                oMonthMap[monthKey][status] = (oMonthMap[monthKey][status] || 0) + 1;
            });

            // Ensure missing statuses are set to 0
            const aStatusArray = Array.from(aStatuses);
            const aFinalData = Object.values(oMonthMap).map(row => {
                aStatusArray.forEach(status => {
                    row[status] = row[status] || 0;
                });
                return row;
            });

            return {
                monthlyValue: aFinalData,
                statuses: aStatusArray
            };
        },
     _prepareBranchStatusData: function (aFilteredData) {
        const aStatuses = ["In Progress", "Resolved", "Pending"];
        const mBranches = new Map();

        aFilteredData.forEach(item => {
            if (!aStatuses.includes(item.Status)) {
                return;
            }

            const sBranchCode = String(item.BranchCode ?? "").trim();

            if (!mBranches.has(sBranchCode)) {
                mBranches.set(sBranchCode, {
                    Branch: item.BranchName || sBranchCode || "Unknown branch",
                    "In Progress": 0,
                    Resolved: 0,
                    Pending: 0
                });
            }

            mBranches.get(sBranchCode)[item.Status]++;
        });

        return Array.from(mBranches.values()).sort((a, b) =>
            a.Branch.localeCompare(b.Branch)
        );
    },

    _prepareComplaintTypeData: function (aFilteredData) {
        const mTypes = new Map();

        (aFilteredData || []).forEach(item => {
            const sType = String(item.ComplaintType || "").trim() || "Unknown";

            if (!mTypes.has(sType)) {
                mTypes.set(sType, {
                    Type: sType,
                    Count: 0
                });
            }

            mTypes.get(sType).Count++;
        });

        return Array.from(mTypes.values()).sort((a, b) =>
            b.Count - a.Count || a.Type.localeCompare(b.Type)
        );
    },

    _preparePropertyComplaintData: function (aFilteredData) {
        const mProperties = new Map();

        aFilteredData.forEach(item => {
            const sBranchCode = String(item.BranchCode ?? "").trim();
            const sBranchName = item.BranchName || sBranchCode || "Unknown";

            if (!mProperties.has(sBranchCode)) {
                mProperties.set(sBranchCode, {
                    Branch: sBranchName,
                    Count: 0
                });
            }

            mProperties.get(sBranchCode).Count++;
        });

        return Array.from(mProperties.values()).sort((a, b) =>
            a.Branch.localeCompare(b.Branch)
        );
    },

    _buildComplaintColorRules: function (aRows, sDimensionName, sValueField, sLabelField, aPalette) {
        const aColors = aPalette || _getComplaintChartPalette(aRows.length);
        return aRows.map((oRow, iIndex) => ({
            dataContext: { [sDimensionName]: oRow[sValueField] },
            displayName: oRow[sLabelField],
            properties: { color: aColors[iIndex % aColors.length] }
        }));
    },

    _aggregateAndSetAllChartData: function (aFilteredData, dStart, dEnd) {

    // Daily trend follows the applied filters (date range uses Complaint Date)
    const oDailyStatusData = this._prepareDailyStatusData(aFilteredData, dStart, dEnd);
    const oMonthlyStatusData = this._prepareMonthlyStatusData(aFilteredData);
    // const oYearlyStatusData = this._prepareYearlyStatusData(aFilteredData);
    const aBranchStatusData = this._prepareBranchStatusData(aFilteredData);
    const aPropertyComplaintData = this._preparePropertyComplaintData(aFilteredData);
    const aStatusCountData = this._prepareStatusCountData(aFilteredData);
    const aComplaintTypeData = this._prepareComplaintTypeData(aFilteredData);

    const oChartModel = this.getView().getModel("chartData").getData() || {};

    const iDailyTotalCount = oDailyStatusData.dailyValue.reduce(
        (iTotal, oRow) => iTotal +
            (oRow.Pending || 0) +
            (oRow["In Progress"] || 0) +
            (oRow.Resolved || 0),
        0
    );

    this.getView().getModel("chartData").setData({
        ...oChartModel,
        propertyWiseComplaints: aPropertyComplaintData,
        statusCounts: aStatusCountData,
        dailyValue: oDailyStatusData.dailyValue,
        dailyStatuses: oDailyStatusData.statuses,
        dailyTotalCount: iDailyTotalCount,
        monthlyValue: oMonthlyStatusData.monthlyValue,
        monthlyStatuses: oMonthlyStatusData.statuses,
        yearlyValue: aBranchStatusData,
        yearlyStatuses: aBranchStatusData.statuses,
        complaintTypeValue: aComplaintTypeData
    });

    // Build a palette that grows with the number of slices so pie colors never repeat
    const oBundle = this.getView().getModel("i18n").getResourceBundle();
    const aPropertyPalette = _getComplaintChartPalette(aPropertyComplaintData.length);
    const aDailyPalette = _getComplaintChartPalette(oDailyStatusData.dailyValue.length);
    const aTypePalette = _getComplaintChartPalette(aComplaintTypeData.length);

    this.getView().setModel(new JSONModel({
        propertyRules: this._buildComplaintColorRules(
            aPropertyComplaintData,
            oBundle.getText("BranchName"),
            "Branch",
            "Branch",
            aPropertyPalette
        ),
        dailyRules: this._buildComplaintColorRules(
            oDailyStatusData.dailyValue,
            "Day",
            "date",
            "day",
            aDailyPalette
        ),
        propertyPalette: aPropertyPalette,
        dailyPalette: aDailyPalette,
        typeRules: this._buildComplaintColorRules(
            aComplaintTypeData,
            oBundle.getText("ComplaintType"),
            "Type",
            "Type",
            aTypePalette
        ),
        typePalette: aTypePalette
    }), "chartColorModel");
},
_updateStatusChartFeeds: function (sChartId, sChartType) {
    const oChart = this.byId(sChartId);
    if (!oChart) {
        return;
    }

    const oBundle = this.i18nModel || this.getView().getModel("i18n").getResourceBundle();
    const sMeasure = oBundle.getText("ComplaintCount");
    const sDimension = "Status";
    const bPie = sChartType === "pie";

    oChart.setVizProperties({ legend: { visible: false } });
    oChart.destroyFeeds();
    oChart.addFeed(new FeedItem({
        uid: bPie ? "size" : "valueAxis",
        type: "Measure",
        values: [sMeasure]
    }));

    if (bPie) {
        oChart.addFeed(new FeedItem({
            uid: "color",
            type: "Dimension",
            values: [sDimension]
        }));
        return;
    }

    // Cartesian charts use only categoryAxis; bar colors come from the
    // status dataPointStyle rules so bars stay centered under their labels.
    oChart.addFeed(new FeedItem({
        uid: "categoryAxis",
        type: "Dimension",
        values: [sDimension]
    }));
},

_updatePropertyChartFeeds: function (sChartId, sChartType) {
    const oChart = this.byId(sChartId);
    if (!oChart) {
        return;
    }

    const oBundle = this.i18nModel || this.getView().getModel("i18n").getResourceBundle();
    const sDimension = oBundle.getText("BranchName");
    const sMeasure = oBundle.getText("ComplaintCount");
    const bPie = sChartType === "pie";

    oChart.setVizProperties({ legend: { visible: false } });
    oChart.destroyFeeds();
    oChart.addFeed(new FeedItem({
        uid: bPie ? "size" : "valueAxis",
        type: "Measure",
        values: [sMeasure]
    }));

    if (bPie) {
        oChart.addFeed(new FeedItem({
            uid: "color",
            type: "Dimension",
            values: [sDimension]
        }));
    } else {
        oChart.addFeed(new FeedItem({
            uid: "categoryAxis",
            type: "Dimension",
            values: [sDimension]
        }));
    }
},

_updateDailyChartFeeds: function (sChartId, sChartType) {
    const oChart = this.byId(sChartId);
    if (!oChart) {
        return;
    }

    const aMeasures = ["Pending", "In Progress", "Resolved"];
    const sDimension = "Day";
    const bPie = sChartType === "pie";
    const bStacked = sChartType === "stacked_column" || sChartType === "stacked_bar";

    oChart.setVizProperties({ legend: { visible: false } });
    oChart.destroyFeeds();

    if (bPie) {
        // Pie: one slice per day, sized by the total complaints of that day
        oChart.addFeed(new FeedItem({
            uid: "size",
            type: "Measure",
            values: ["Total"]
        }));
        oChart.addFeed(new FeedItem({
            uid: "color",
            type: "Dimension",
            values: [sDimension]
        }));
        return;
    }

    oChart.addFeed(new FeedItem({
        uid: "valueAxis",
        type: "Measure",
        values: aMeasures
    }));
    oChart.addFeed(new FeedItem({
        uid: "categoryAxis",
        type: "Dimension",
        values: [sDimension]
    }));

    if (bStacked) {
        // Stacked column/bar: color feed stacks the three statuses in one bar
        oChart.addFeed(new FeedItem({
            uid: "color",
            type: "Measure",
            values: aMeasures
        }));
    }
},

_updateTypeChartFeeds: function (sChartId, sChartType) {
    const oChart = this.byId(sChartId);
    if (!oChart) {
        return;
    }

    const oBundle = this.i18nModel || this.getView().getModel("i18n").getResourceBundle();
    const sMeasure = oBundle.getText("ComplaintCount");
    const sDimension = oBundle.getText("ComplaintType");
    const bPie = sChartType === "pie";

    oChart.setVizProperties({ legend: { visible: false } });
    oChart.destroyFeeds();
    oChart.addFeed(new FeedItem({
        uid: bPie ? "size" : "valueAxis",
        type: "Measure",
        values: [sMeasure]
    }));

    if (bPie) {
        oChart.addFeed(new FeedItem({
            uid: "color",
            type: "Dimension",
            values: [sDimension]
        }));
        return;
    }

    // Cartesian charts keep the bars centered on their category labels and
    // take their colors from the type dataPointStyle rules.
    oChart.addFeed(new FeedItem({
        uid: "categoryAxis",
        type: "Dimension",
        values: [sDimension]
    }));
},

onComplaintChartSelect: function (oEvent) {
    const oPoint = (oEvent.getParameter("data") || [])[0]?.data;
    if (!oPoint) {
        return;
    }

    const oChart = oEvent.getSource();
    if (oChart && oChart.getId().indexOf("CD_propertyComplaintChart") !== -1) {
        const sDimension = oChart.getDataset()?.getDimensions()[0]?.getName();
        const sBranch = oPoint[sDimension] || oPoint.Branch;

        if (!sBranch) {
            return;
        }

        const aRows = (this._aCurrentFilteredData || []).filter(
            oComplaint => oComplaint.BranchName === sBranch
        );

        return this._openComplaintDrilldown(sBranch + " (" + aRows.length + ")", aRows);
    }

    if (oChart && oChart.getId().indexOf("CD_lineChartYearly") !== -1) {
        const sDimension = oChart.getDataset()?.getDimensions()[0]?.getName();
        const sComplaintType = oPoint[sDimension] || oPoint.Type;

        if (!sComplaintType) {
            return;
        }

        const aRows = (this._aCurrentFilteredData || []).filter(
            oComplaint => (String(oComplaint.ComplaintType || "").trim() || "Unknown") === sComplaintType
        );

        return this._openComplaintDrilldown(sComplaintType + " (" + aRows.length + ")", aRows);
    }

    const aStatuses = ["Pending", "In Progress", "Resolved"];
    const aMeasures = aStatuses.filter(sStatus =>
        Object.prototype.hasOwnProperty.call(oPoint, sStatus)
    );

    const sStatus = aStatuses.includes(oPoint.Status)
        ? oPoint.Status
        : aMeasures.length === 1 ? aMeasures[0] : "";

    // Day dimension value is the ISO date of the bar
    const vDay = oPoint.Day;
    const sMonth = oPoint.Month;
    const sBranch = oPoint.Branch;
    const bHasDay = typeof vDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(vDay);

    if (!sStatus && !bHasDay && !sBranch && !sMonth) {
        console.warn("Could not identify the clicked complaint status.", oPoint);
        return;
    }

    // The daily charts are built from the filtered data
    const aSourceData = this._aCurrentFilteredData || [];

    const aRows = aSourceData.filter(oComplaint => {
        if (sStatus && oComplaint.Status !== sStatus) {
            return false;
        }

        if (sBranch && oComplaint.BranchName !== sBranch) {
            return false;
        }

        if (bHasDay) {
            // Daily chart keys every complaint by its complaint (raised) date
            const dComplaintDate = this._getComplaintDate(oComplaint);
            if (!dComplaintDate || this._toDateKey(dComplaintDate) !== vDay) {
                return false;
            }
        }

        if (sMonth) {
            const dDate = this._getComplaintDate(oComplaint);
            if (!dDate) {
                return false;
            }

            if (dDate.toLocaleString("en-US", {
                month: "short",
                year: "numeric"
            }) !== sMonth) {
                return false;
            }
        }

        return true;
    });

    const sGroup = sBranch || sMonth || vDay;
    const sTitle = (sGroup ? sGroup + " – " : "") +
        (sStatus ? sStatus + " " : "") + "(" + aRows.length + ")";

    return this._openComplaintDrilldown(sTitle, aRows);
},

_openComplaintDrilldown: async function (sTitle, aRows) {
    const oView = this.getView();

    if (!this._pComplaintDialog) {
        this._pComplaintDialog = Fragment.load({
            id: oView.getId(),
            name: "sap.ui.com.project1.fragment.ComplaintListDialog",
            controller: this
        }).then(oDialog => {
            oView.addDependent(oDialog);
            return oDialog;
        }).catch(oError => {
            this._pComplaintDialog = null;
            throw oError;
        });
    }

    try {
        const oDialog = await this._pComplaintDialog;
        const mStatusOrder = {
            "Pending": 1,
            "In Progress": 2,
            "Resolved": 3
        };
        const aSortedRows = aRows.slice()
            .sort((a, b) =>
                (this._getComplaintDate(b)?.getTime() ?? 0) -
                (this._getComplaintDate(a)?.getTime() ?? 0)
            )
            .map(oRow => Object.assign({}, oRow, {
                StatusOrder: mStatusOrder[oRow.Status] || 4
            }));

        const oModel = oDialog.getModel("complaintDrilldown");
        const oData = { title: sTitle, rows: aSortedRows };

        if (oModel) {
            oModel.setData(oData);
        } else {
            oDialog.setModel(new JSONModel(oData), "complaintDrilldown");
        }

        oDialog.open();
    } catch (oError) {
        console.error("Could not open the complaint list.", oError);
        MessageToast.show("Could not open the complaint list.");
    }
},

onCloseComplaintDrilldown: async function () {
    if (this._pComplaintDialog) {
        const oDialog = await this._pComplaintDialog;
        oDialog.close();
    }
},

onComplaintDrilldownRowPress: async function (oEvent) {
    const oItem = oEvent.getParameter("listItem");
    const oContext = oItem?.getBindingContext("complaintDrilldown");

    if (!oContext) {
        return;
    }

    await this.onCloseComplaintDrilldown();
    this.getRouter().navTo("RouteComplaintDetails", { sPath: "Dashboard" });
},

        getComplaintGroupHeader: function (oGroup) {
            const mStatusByOrder = {
                1: "Pending",
                2: "In Progress",
                3: "Resolved"
            };
            const sStatus = mStatusByOrder[oGroup?.key] || "Unknown";
            return this.getStyledGroupHeader({ key: sStatus });
        },

        onCloseDialog: function (oEvent) {
            oEvent.getSource().getParent().getParent().close();
        },
        // --- CHART TYPE SWITCHERS ---
        IN_onPressPropertyColumn: function () {
            this._updatePropertyChartFeeds("CD_propertyComplaintChart", "column");
            this.getView().getModel("ComplaintChartModel").setProperty("/propertyType", "column");
        },
        IN_onPressPropertyBar: function () {
            this._updatePropertyChartFeeds("CD_propertyComplaintChart", "bar");
            this.getView().getModel("ComplaintChartModel").setProperty("/propertyType", "bar");
        },
        IN_onPressPropertyLine: function () {
            this._updatePropertyChartFeeds("CD_propertyComplaintChart", "line");
            this.getView().getModel("ComplaintChartModel").setProperty("/propertyType", "line");
        },
        IN_onPressPropertyPie: function () {
            this._updatePropertyChartFeeds("CD_propertyComplaintChart", "pie");
            this.getView().getModel("ComplaintChartModel").setProperty("/propertyType", "pie");
        },
        IN_onPressStatusColumn: function () {
            this._updateStatusChartFeeds("DailyChartMonthly", "column");
            this.getView().getModel("ComplaintChartModel").setProperty("/DailyType", "column");
        },
        IN_onPressStatusBar: function () {
            this._updateStatusChartFeeds("DailyChartMonthly", "bar");
            this.getView().getModel("ComplaintChartModel").setProperty("/DailyType", "bar");
        },
        IN_onPressStatusLine: function () {
            this._updateStatusChartFeeds("DailyChartMonthly", "line");
            this.getView().getModel("ComplaintChartModel").setProperty("/DailyType", "line");
        },
        IN_onPressStatusPie: function () {
            this._updateStatusChartFeeds("DailyChartMonthly", "pie");
            this.getView().getModel("ComplaintChartModel").setProperty("/DailyType", "pie");
        },
        IN_onPressMonthlyColumn: function () {
            this._updateDailyChartFeeds("CD_Monthlyid", "stacked_column");
            this.getView().getModel("ComplaintChartModel").setProperty("/monthlyType", "stacked_column");
        },
        IN_onPressMonthlyBar: function () {
            this._updateDailyChartFeeds("CD_Monthlyid", "stacked_bar");
            this.getView().getModel("ComplaintChartModel").setProperty("/monthlyType", "stacked_bar");
        },
        IN_onPressMonthlyLine: function () {
            this._updateDailyChartFeeds("CD_Monthlyid", "line");
            this.getView().getModel("ComplaintChartModel").setProperty("/monthlyType", "line");
        },
        IN_onPressMonthlyPie: function () {
            this._updateDailyChartFeeds("CD_Monthlyid", "pie");
            this.getView().getModel("ComplaintChartModel").setProperty("/monthlyType", "pie");
        },
        IN_onPressYearlyColumn: function () {
            this._updateTypeChartFeeds("CD_lineChartYearly", "column");
            this.getView().getModel("ComplaintChartModel").setProperty("/yearlyType", "column");
        },
        IN_onPressYearlyBar: function () {
            this._updateTypeChartFeeds("CD_lineChartYearly", "bar");
            this.getView().getModel("ComplaintChartModel").setProperty("/yearlyType", "bar");
        },
        IN_onPressYearlyLine: function () {
            this._updateTypeChartFeeds("CD_lineChartYearly", "line");
            this.getView().getModel("ComplaintChartModel").setProperty("/yearlyType", "line");
        },
        IN_onPressYearlyPie: function () {
            this._updateTypeChartFeeds("CD_lineChartYearly", "pie");
            this.getView().getModel("ComplaintChartModel").setProperty("/yearlyType", "pie");
        },

        onClearFilters: function () {
            // Same as the damage dashboard: clear only resets the filter controls.
            // Charts are refreshed only when Go is pressed.
            this.byId("CD_statusFilter").setSelectedKey("");
            this.byId("CD_assignedStaffFilter")?.setSelectedKey("");
            this.byId("CD_branchFilter").setSelectedKeys([]);

            const oRange = this.byId("CD_complain_Date");

            this._bClearingFilters = true;
            try {
                if (oRange.getDateValue() || oRange.getSecondDateValue() || oRange.getValue()) {
                    // First press empties the date range
                    oRange.setDateValue(null);
                    oRange.setSecondDateValue(null);
                    oRange.setValue("");
                } else {
                    // Pressing clear again restores the current month dates
                    this._setCurrentMonthDateRange();
                }
                oRange.setValueState("None");
                oRange.setValueStateText("");
            } finally {
                this._bClearingFilters = false;
            }
        },

        onPressback: function () {
            this.getRouter().navTo("RouteTilePage");
        },

        onLogout: function () {
            this.getRouter().navTo("RouteLoginPage");
        },

    });
})