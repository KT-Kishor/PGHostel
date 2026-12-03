sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/ui/core/Fragment",
    "../model/formatter"
], function (BaseController, JSONModel, MessageToast, Fragment, formatter) {
    "use strict";
    const INITIAL_CHART_TYPES = {
        statusType: "pie",
        monthlyType: "column",
        DailyType: "column",
        yearlyType: "bar"

    };
    return BaseController.extend("sap.ui.com.project1.controller.ComplainDashboard", {
        Formatter: formatter,

        _oGroupedInvoices: {},
        _aCurrentFilteredData: [],
        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteComplainDashboard").attachMatched(this._onRouteMatched, this);
            const oChartData = {
                statusDistribution: [],
                monthlyValue: [],
                yearlyTrend: [],
                paymentBreakdown: [],
                dailyValue: []
            };
            this.getView().setModel(new JSONModel(oChartData), "chartData");
            this.getView().setModel(new JSONModel(INITIAL_CHART_TYPES), "ComplaintChartModel");
        },
        onNavBack: function () {
            if (this.sPath === "Complaindetails") {
                var oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteComplaintDetails");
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
            var oVizFrame = this.getView().byId("CD_donutChartStatus");

            this.getView().getModel("ComplaintChartModel").setData(JSON.parse(JSON.stringify(INITIAL_CHART_TYPES)));
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
            this.getView().getModel("LoginModel").setProperty("/HeaderName", this.i18nModel.getText("hostelDashboard"));
            this.byId("CD_donutChartStatus").vizSelection([], { clearSelection: true });

            var legendPosition = sap.ui.Device.system.phone ? "left" : "right";
            oVizFrame.setVizProperties({
                legend: {
                    position: legendPosition
                }
            });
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
            const sSelectedKey = oCombo.getSelectedKey();

            if (sSelectedKey && !aAssignedBy.some(e => e.AssignedBy === sSelectedKey)) {
                oCombo.setSelectedKey("");
            }
        },
        onFilterChange: function () {
            if (!this.rawComplainData) {
                return;
            }

            this.getBusyDialog();

            setTimeout(() => {
                try {
                    const aSelectedBranches = this.byId("CD_branchFilter").getSelectedKeys();
                    const sSelectedStatus = this.byId("CD_statusFilter").getSelectedKey();
                    const sAssignedBy = this.byId("CD_assignedStaffFilter").getSelectedKey();

                    const oDateRange = this.byId("CD_complain_Date");
                    const dFrom = oDateRange.getDateValue();
                    const dTo = oDateRange.getSecondDateValue();
                  
                    if (!dFrom || !dTo || dFrom > dTo) {
                        oDateRange.setValueState("Error");
                        oDateRange.setValueStateText("Select a valid start and end date.");
                        return;
                    }

                    oDateRange.setValueState("None");

                    const dStart = new Date(dFrom);
                    const dEnd = new Date(dTo);
                    dStart.setHours(0, 0, 0, 0);
                    dEnd.setHours(23, 59, 59, 999);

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
                        return dItemDate !== null && dItemDate >= dStart && dItemDate <= dEnd;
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
        _getComplaintDate: function (item) {
            const vDate = item.ComplaintRaisedDate || item.InvoiceDate;
            if (!vDate) {
                return null;
            }

            const aParts = typeof vDate === "string" &&
                /^(\d{4})-(\d{2})-(\d{2})$/.exec(vDate);

            const dDate = aParts
                ? new Date(Number(aParts[1]), Number(aParts[2]) - 1, Number(aParts[3]))
                : new Date(vDate);

            return Number.isNaN(dDate.getTime()) ? null : dDate;
        },
        onBranchChange: function () {
            if (!this.rawComplainData) return;
            const aSelectedBranches = this.byId("CD_branchFilter").getSelectedKeys();

            // Filter ONLY by branch
            const aBranchFilteredData = this.rawComplainData.filter(item =>
                aSelectedBranches.length === 0 ||
                aSelectedBranches.includes(item.BranchCode)
            );

            //  Update Assigned Staff ONLY here
            this._updateAssignedStaffByBranch(aBranchFilteredData);

            //  Then apply full filtering
            this.onFilterChange();
        },


  _prepareDailyStatusData: function (aData, dFrom, dTo) {

    const dStart = new Date(dFrom);
    const dEnd = new Date(dTo);
    const aStatuses = ["Pending", "In Progress", "Resolved"];

    const aDailyData = [];

    for (let d = new Date(dStart); d <= dEnd; d.setDate(d.getDate() + 1)) {

        const day = String(d.getDate());

        const dateStr =
            d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0");

        const oRow = {
            day: day,
            date: dateStr
        };

        aStatuses.forEach(status => {
            oRow[status] = 0;
        });

        aDailyData.push(oRow);
    }

    aData.forEach(item => {

        const dItemDate = this._getComplaintDate(item);
        if (dItemDate && aStatuses.includes(item.Status)) {

            dItemDate.setHours(0,0,0,0);

            const dateStr =
                dItemDate.getFullYear() + "-" +
                String(dItemDate.getMonth() + 1).padStart(2, "0") + "-" +
                String(dItemDate.getDate()).padStart(2, "0");

            const rowIndex = aDailyData.findIndex(row => row.date === dateStr);

            if (rowIndex !== -1) {

                const status = item.Status || "Unknown";

                aDailyData[rowIndex][status] =
                    (aDailyData[rowIndex][status] || 0) + 1;
            }
        }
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

    _aggregateAndSetAllChartData: function (aFilteredData, dStart, dEnd) {

    // Daily should NOT depend on date filter
    const oDailyStatusData = this._prepareDailyStatusData(aFilteredData, dStart, dEnd);
    const oMonthlyStatusData = this._prepareMonthlyStatusData(aFilteredData);
    // const oYearlyStatusData = this._prepareYearlyStatusData(aFilteredData);
    const aBranchStatusData = this._prepareBranchStatusData(aFilteredData);

    // Aggregate Status Distribution
    const oStatusCount = aFilteredData.reduce((acc, item) => {
        const sStatus = item.Status || "Unknown";
        acc[sStatus] = (acc[sStatus] || 0) + 1;
        return acc;
    }, {});

    let aStatusDistribution = Object.entries(oStatusCount).map(
        ([status, count]) => ({
            Status: status,
            Count: count
        })
    );

    const aStatusOrder = ["Pending", "In Progress", "Resolved"];
    const mStatusColors = {
        "Pending": "#E76500",
        "In Progress": "#0070F2",
        "Resolved": "#30914C"
    };

    const mDistribution = new Map(
        aStatusDistribution.map(oRow => [oRow.Status, oRow])
    );

    aStatusDistribution = aStatusOrder
        .map(sStatus => mDistribution.get(sStatus))
        .filter(Boolean);

    this.byId("CD_donutChartStatus").setVizProperties({
        plotArea: {
            colorPalette: aStatusDistribution.length
                ? aStatusDistribution.map(oRow => mStatusColors[oRow.Status])
                : aStatusOrder.map(sStatus => mStatusColors[sStatus])
        }
    });
    const oChartModel = this.getView().getModel("chartData").getData() || {};

    this.getView().getModel("chartData").setData({
        ...oChartModel,
        statusDistribution: aStatusDistribution,
        dailyValue: oDailyStatusData.dailyValue,
        dailyStatuses: oDailyStatusData.statuses,
        monthlyValue: oMonthlyStatusData.monthlyValue,
        monthlyStatuses: oMonthlyStatusData.statuses,
        yearlyValue: aBranchStatusData,
        yearlyStatuses: aBranchStatusData.statuses
    });
},
onComplaintChartSelect: function (oEvent) {
    const oPoint = (oEvent.getParameter("data") || [])[0]?.data;
    if (!oPoint) {
        return;
    }

    const aStatuses = ["Pending", "In Progress", "Resolved"];
    const aMeasures = aStatuses.filter(sStatus =>
        Object.prototype.hasOwnProperty.call(oPoint, sStatus)
    );

    const sStatus = aStatuses.includes(oPoint.Status)
        ? oPoint.Status
        : aMeasures.length === 1 ? aMeasures[0] : "";

    if (!sStatus) {
        console.warn("Could not identify the clicked complaint status.", oPoint);
        return;
    }

    const vDay = oPoint.Day;
    const sMonth = oPoint.Month;
    const sBranch = oPoint.Branch;

    const aRows = (this._aCurrentFilteredData || []).filter(oComplaint => {
        if (oComplaint.Status !== sStatus) {
            return false;
        }

        if (sBranch && oComplaint.BranchName !== sBranch) {
            return false;
        }

        if (vDay != null || sMonth) {
            const dDate = this._getComplaintDate(oComplaint);
            if (!dDate) {
                return false;
            }

            if (sMonth && dDate.toLocaleString("en-US", {
                month: "short",
                year: "numeric"
            }) !== sMonth) {
                return false;
            }

            const sDate = [
                dDate.getFullYear(),
                String(dDate.getMonth() + 1).padStart(2, "0"),
                String(dDate.getDate()).padStart(2, "0")
            ].join("-");

            if (vDay != null && sDate !== String(vDay)) {
                return false;
            }
        }

        return true;
    });

    const sGroup = sBranch || sMonth || vDay;
    const sTitle = (sGroup ? sGroup + " – " : "") +
        sStatus + " (" + aRows.length + ")";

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
        const aSortedRows = aRows.slice().sort((a, b) =>
            (this._getComplaintDate(b)?.getTime() ?? 0) -
            (this._getComplaintDate(a)?.getTime() ?? 0)
        );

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
        onCloseDialog: function (oEvent) {
            oEvent.getSource().getParent().getParent().close();
        },
        // --- CHART TYPE SWITCHERS ---
        IN_onPressStatusPie: function () { this.getView().getModel("ComplaintChartModel").setProperty("/statusType", "pie"); },
        // IN_onPressStatusBar: function () { this.getView().getModel("ComplaintChartModel").setProperty("/statusType", "bar"); },
        IN_onPressStatusDonut: function () { this.getView().getModel("ComplaintChartModel").setProperty("/statusType", "donut"); },
        IN_onPressDailyBar: function () { this.getView().getModel("ComplaintChartModel").setProperty("/DailyType", "bar"); },
        IN_onPressDailyLine: function () { this.getView().getModel("ComplaintChartModel").setProperty("/DailyType", "line"); },
        IN_onPressMonthlyPie: function () { this.getView().getModel("ComplaintChartModel").setProperty("/monthlyType", "column"); },
        IN_onPressMonthlyBar: function () { this.getView().getModel("ComplaintChartModel").setProperty("/monthlyType", "bar"); },
        IN_onPressYearlyBar: function () { this.getView().getModel("ComplaintChartModel").setProperty("/yearlyType", "bar"); },
        IN_onPressYearlyLine: function () { this.getView().getModel("ComplaintChartModel").setProperty("/yearlyType", "line"); },

        onClearFilters: function () {
            // Get current date and calculate month range
            var oToday = new Date();
            var oFirstDay = new Date(oToday.getFullYear(), oToday.getMonth(), 1);
            var oLastDay = new Date(oToday.getFullYear(), oToday.getMonth() + 1, 0);

            // Clear all filter controls FIRST with proper reset
            this.byId("CD_statusFilter").setSelectedKey("");
            this.byId("CD_assignedStaffFilter").setSelectedKey("");
            this.byId("CD_branchFilter").setSelectedKeys([]);

            // Then set date range to current month
            this.byId("CD_complain_Date").setDateValue(oFirstDay);
            this.byId("CD_complain_Date").setSecondDateValue(oLastDay);

            // Reset filtered data
            this._aCurrentFilteredData = null;

            // Trigger filter with delay
            setTimeout(() => {
                this.onFilterChange();
            }, 100);
        },

        onPressback: function () {
            this.getRouter().navTo("RouteTilePage");
        },

        onLogout: function () {
            this.getRouter().navTo("RouteLoginPage");
        },

    });
})