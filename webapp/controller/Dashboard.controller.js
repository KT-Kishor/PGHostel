sap.ui.define([
    "./BaseController",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "../model/formatter",
    "sap/viz/ui5/controls/common/feeds/FeedItem",
    "sap/viz/ui5/data/FlattenedDataset"
], function (BaseController, MessageToast, JSONModel, Formatter, FeedItem, FlattenedDataset) {
    "use strict";
    return BaseController.extend("sap.ui.com.project1.controller.Dashboard", {
        Formatter: Formatter,
        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteDashboard").attachMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function () {
            this.getBusyDialog();
            try {
                this.commonLoginFunction();

                const oRange = this.byId("CD_id_BookingDate");

                const oToday = new Date();
            const iYear1 = oToday.getFullYear();
            const iMonth1 = oToday.getMonth();

            oRange.setDateValue(new Date(iYear1, iMonth1, 1));
            oRange.setSecondDateValue(new Date(iYear1, iMonth1 + 1, 0));
            this.getView().setModel(new JSONModel({ monthly: "column", daily: "bar", status: "line", payment: "column" }), "chartTypeModel");


                this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
                this._ViewDatePickersReadOnly(["D_id_year"], this.getView());
                const oNow = new Date();
                const iMonth = oNow.getMonth() + 1;
                const iYear = oNow.getFullYear();
           
                // this.byId("D_id_month").setSelectedKey(String(iMonth));
                this.byId("D_id_year").setValue(String(iYear));
                   this.getView().findAggregatedObjects(true, function (oControl) {
                     return oControl.isA("sap.viz.ui5.controls.VizFrame");
                    }).forEach(function (oVizFrame) {

                        oVizFrame.setVizProperties({
                                 legend: {
                                    visible: false
                                     }
                             });
                             });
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
                await this._loadCustomers();
                await this._loadUserBranches();
                await this.loadDashboardData();
                await this.D_search();

            } catch (err) {
                MessageToast.show("Something went wrong");
            } finally {
                this.closeBusyDialog();
            }
        },
     onBookingChartSelect: async function (oEvent) {
     var oView = this.getView();
    var oChart = oEvent.getSource();
    var sChartId = oChart.getId();

    // Get clicked chart data
    var aSelectedData = oEvent.getParameter("data");

    if (!aSelectedData || !aSelectedData.length) {
        return;
    }

    var oSelectedData = aSelectedData[0].data;

    // Get selected month
    if(sChartId.includes("bookingChart")){
    var sMonth = oSelectedData.Month;
    var iYear = new Date().getFullYear();

    // If year is available in chart data, use it
    if (oSelectedData.Year) {
        iYear = Number(oSelectedData.Year);
    }

    // Convert month to number (supports month names)
    var iMonth = typeof sMonth === "number"
        ? sMonth
        : new Date(Date.parse(sMonth + " 1, 2000")).getMonth() + 1;

    if (!iMonth || iMonth > 12) {
        return;
    }

    // Calculate start and end dates
    var sStartDate = [
        iYear,
        String(iMonth).padStart(2, "0"),
        "01"
    ].join("-");

    var iLastDay = new Date(iYear, iMonth, 0).getDate();

    var sEndDate = [
        iYear,
        String(iMonth).padStart(2, "0"),
        String(iLastDay).padStart(2, "0")
    ].join("-");
}else if(sChartId.includes("dailyBookingChart")){
    var sStartDate = oSelectedData.Day.split("/").reverse().join("-");
    var sEndDate = oSelectedData.Day.split("/").reverse().join("-");
}else if(sChartId.includes("statusBookingChart")){
    const oRange = this.byId("CD_id_BookingDate");

          const dFrom = oRange.getDateValue()
    ? this.Formatter.formatDate(oRange.getDateValue())
    : null;

const dTo = oRange.getSecondDateValue()
    ? this.Formatter.formatDate(oRange.getSecondDateValue())
    : null;

    var sStartDate=dFrom?.split("/").reverse().join("-");
    var sEndDate=dTo?.split("/").reverse().join("-");
}else{
      const oRange = this.byId("CD_id_BookingDate");

          const dFrom = oRange.getDateValue()
    ? this.Formatter.formatDate(oRange.getDateValue())
    : null;

const dTo = oRange.getSecondDateValue()
    ? this.Formatter.formatDate(oRange.getSecondDateValue())
    : null;

    var sStartDate=dFrom?.split("/").reverse().join("-");
    var sEndDate=dTo?.split("/").reverse().join("-");
}


    // Open fragment
    if (!this.SR_Dialog) {
        this.SR_Dialog = sap.ui.xmlfragment(
            oView.getId(),
            "sap.ui.com.project1.fragment.BookingDashboard",
            this
        );

        oView.addDependent(this.SR_Dialog);
    }

    this.SR_Dialog.open();

    // API filters
    var filters = {
        BookingStartDate: sStartDate,
        BookingEndDate: sEndDate,
        BranchCode: this.oUserBranch || ""
    };
    sChartId.includes("statusBookingChart")? filters.Status = oSelectedData.Status : "";
    sChartId.includes("paymentTypeChart")? filters.PaymentType = oSelectedData.PaymentType : "";

   this.getBusyDialog();
    var oCustomerData = await this.ajaxReadWithJQuery(
        "HM_Customer",
        filters
    );
    
                    const customerData = Array.isArray(oCustomerData.Customers) ? oCustomerData.Customers : [oCustomerData.Customers];

                    const branchData = this.getView().getModel("sBRModel")?.getData() || [];

                    // Map BranchCode → BranchName
                    const mappedData = customerData.map(customer => {
                        const branch = branchData.find(br => br.BranchID === customer.BranchCode);
                        return {
                            ...customer,
                            BranchName: branch ? branch.Name : customer.BranchCode // fallback
                        };
                    });
    this.closeBusyDialog();
    this.SR_Dialog.setModel(
        new sap.ui.model.json.JSONModel(mappedData),
        "HostelModel"
    );
},
onCloseMemberSelectionDialog: function () {
    this.SR_Dialog.close();

},
        loadDashboardData: async function () {
            // sap.ui.core.BusyIndicator.show(0);
            // this.getBusyDialog();
            try {
                if (!this._aUserBranches || this._aUserBranches.length === 0) {
                    return;
                }
                var oFilter = {
                    BranchID: this._aUserBranches.includes("ALL") ? "" : this._aUserBranches.join(",")
                };
                const oData = await this.ajaxReadWithJQuery("HM_Booking", oFilter);
                var aData = Array.isArray(oData.commentData) ? oData.commentData : [oData.commentData];
                

                    const branchData = this.getView().getModel("sBRModel")?.getData() || [];

                    // Map BranchCode → BranchName
                    const mappedData = aData.map(customer => {
                        const branch = branchData.find(br => br.BranchID === customer.BranchCode);
                        return {
                            ...customer,
                            BranchName: branch ? branch.Name : customer.BranchCode // fallback
                        };
                    });
                this._aAllBookings = mappedData;
                this.dashboardSetDate(mappedData, this._aUserBranches);
                // sap.ui.core.BusyIndicator.hide();
                this.closeBusyDialog();
            } catch (err) {
                MessageToast.show(this.i18nModel.getText("failedLoadDashboard"));
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog();
            }
        },

        dashboardSetDate: function (aData, aBranchesToUse) {
            const aAllowedBranches = aBranchesToUse;
            const aCards = [];
            const today = new Date();
            const todayFormatted =
                today.getFullYear() + "-" +
                String(today.getMonth() + 1).padStart(2, "0") + "-" +
                String(today.getDate()).padStart(2, "0");
            const mStatusStates = {
                New: "Information",   // Blue
                Assigned: "Warning",  // Orange
                Confirmed: "Success", // Green
                Completed: "Success", // Green
                Cancelled: "Error",   // Red
                Rejected: "Error"     // Red
            };
            aData.forEach((oBooking) => {
                if (!["New", "Assigned", "Completed", "Cancelled", "Confirmed", "Rejected"].includes(oBooking.Status)) return;
                if (!aAllowedBranches.includes("ALL") && !aAllowedBranches.includes(oBooking.BranchCode)
                ) return;
                const d = new Date(oBooking.BookingDate);
                const bookingDate = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
                if (bookingDate !== todayFormatted) return;
                aCards.push({
                    BookingID: oBooking.BookingID,
                    BookingDate: this.Formatter.formatDate(oBooking.BookingDate),
                    CustomerName: this._mCustomerMap[oBooking.BookingID],
                    RoomNo: oBooking.RoomNo,
                    Status: oBooking.Status,
                    StatusState: mStatusStates[oBooking.Status] || "None",
                    StartDate: this.Formatter.formatDate(oBooking.StartDate),
                    EndDate: this.Formatter.formatDate(oBooking.EndDate),
                    MemberID : oBooking.MemberID,
                    BranchCode: oBooking.BranchCode,
                    BranchName: oBooking.BranchName
                });
            });
            aCards.sort((a, b) =>
                Number(b.Status === "New") - Number(a.Status === "New")
            );

            this.dashboardModels(aCards);
        },

        // _groupCardsForCarousel: function (aCards, iPerPage) {
        //     const aPages = [];
        //     for (let i = 0; i < aCards.length; i += iPerPage) {
        //         aPages.push(aCards.slice(i, iPerPage + i));
        //     }
        //     return aPages;
        // },

        // _getCardsPerPage: function () {
        //     const container = this.byId("todayCarousel").getDomRef()?.clientWidth;
        //     const cardMinWidth = 300;
        //     const gap = 16;

        //     if (!container) return 1;

        //     return Math.floor(container / (cardMinWidth + gap)) || 1;
        // },

        dashboardModels: function (aCards) {
            this._aTodayCards = aCards;
            // const iPerPage = this._getCardsPerPage();
            // const aPages = this._groupCardsForCarousel(this._aTodayCards, iPerPage);
            this._renderIntegrationCards(aCards);
            // const aMonthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            // const oChartData = Object.keys(oMonthMap).map((sKey) => {
            //     const [year, month] = sKey.split("-");
            //     return {
            //         Month: aMonthNames[parseInt(month, 10) - 1],
            //         Count: oMonthMap[sKey]
            //     };
            // });
            // this.getView().setModel(new JSONModel({ data: oChartData }), "chartModel");
            this._bindMonthlyChart();
        },

        // _renderIntegrationCards: function (aPages) {
        //     const oCarousel = this.byId("todayCarousel");
        //     oCarousel.removeAllItems();
        //     aPages.forEach((aPageCards) => {
        //         const oVBox = new sap.m.VBox();
        //         const oFlex = new sap.m.FlexBox({
        //             direction: "Row",
        //             wrap: "Wrap",
        //             justifyContent: "Start",
        //         });
        //         oFlex.addStyleClass("todayCardsRow");
        //         aPageCards.forEach((oBooking) => {
        //             // inject booking as default model
        //             const oCard = new sap.ui.integration.widgets.Card({
        //                 manifest: "cards/BookingDashboard.json",
        //                 // parameters: {
        //                 //     BookingID: oBooking.BookingID,
        //                 //     BookingDate: oBooking.BookingDate,
        //                 //     CustomerName: oBooking.CustomerName,
        //                 //     StartDate: oBooking.StartDate,
        //                 //     EndDate: oBooking.EndDate
        //                 // }
        //             });
        //             oCard.setModel(new sap.ui.model.json.JSONModel(oBooking), "data");
        //             oCard.addStyleClass("dynamicCard");
        //             oCard.attachAction(this.onCardAction.bind(this));
        //             oFlex.addItem(oCard);
        //         });

        //         oVBox.addItem(oFlex);
        //         oCarousel.addItem(oVBox);
        //     });
        // },

        // onAfterRendering: function () {
        //     window.addEventListener("resize", this._handleResize.bind(this));
        // },

        // _handleResize: function () {
        //     if (!this._aTodayCards) return;

        //     const iPerPage = this._getCardsPerPage();
        //     const aPages = this._groupCardsForCarousel(this._aTodayCards, iPerPage);
        //     this._renderIntegrationCards(aPages);
        // },

        _renderIntegrationCards: function (aCards) {
            const oContainer = this.byId("todayCarousel");
            oContainer.removeAllItems();

            if (!aCards || aCards.length === 0) {
                const oCenterBox = new sap.m.VBox({
                    width: "100%",
                    alignItems: "Center",
                    justifyContent: "Center",
                    items: [
                        new sap.m.IllustratedMessage({
                            title: "No Bookings",
                            description: "No bookings available for today",
                            illustrationType: "sapIllus-NoData",
                            illustrationSize: "Spot"
                        })
                    ]
                });

                oContainer.addItem(oCenterBox);
                return;
            }
            aCards.forEach((oBooking) => {
                const oCard = new sap.ui.integration.widgets.Card({
                    manifest: "cards/BookingDashboard.json",
                    width: "320px"
                });

                oCard.setModel(new JSONModel(oBooking), "data");
                oCard.addStyleClass("dynamicCard");
                oCard.attachAction(this.onCardAction.bind(this));
                
                oContainer.addItem(oCard);
            });
        },
 

        getBranch: async function () {
            const oComponent = this.getOwnerComponent().getModel("sBRModel");
            if (!oComponent) {
                await oComponent._fetchCommonData("HM_Branch", "sBRModel");
            }
            const aData = oComponent?.getData();
            return Array.isArray(aData) ? aData : [];
        },

        onBookingCardPress: function (oEvent) {
            var sBookingID = oEvent.getSource().getBindingContext("todayModel").getObject().BookingID;
            var sMemberID = oEvent.getSource().getBindingContext("todayModel").getObject().MemberID;
            var sEncodedID = btoa(sBookingID.toString());
            this.getOwnerComponent().getRouter().navTo("RouteAdminDetails", {
                sPath: encodeURIComponent(sEncodedID),
                xPath : sMemberID,
                from: "Dashboard"
            });
        },

        onNavBack: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("TilePage", {}, true);
        },

        _bindMonthlyChart: function () {
            const oVizFrame = this.byId("bookingChart");
            if (!oVizFrame) return;

            const sChartType = this.getView().getModel("chartTypeModel").getProperty("/monthlyType");
            const oDataset = new FlattenedDataset({
                dimensions: [{
                    name: "Month",
                    value: "{month}"
                }],
                measures: [{
                    name: "Count",
                    value: "{count}"
                }],
                data: {
                    path: "/data"
                }
            });
            oVizFrame.setModel(this.getView().getModel("monthlyChartModel"));
            oVizFrame.setDataset(oDataset);
            oVizFrame.removeAllFeeds();

            if (sChartType === "pie") {
                oVizFrame.addFeed(new FeedItem({
                    uid: "size",
                    type: "Measure",
                    values: ["Count"]
                }));
                oVizFrame.addFeed(new FeedItem({
                    uid: "color",
                    type: "Dimension",
                    values: ["Month"]
                }));
            } else {
                oVizFrame.addFeed(new FeedItem({
                    uid: "valueAxis",
                    type: "Measure",
                    values: ["Count"]
                }));
                oVizFrame.addFeed(new FeedItem({
                    uid: "categoryAxis",
                    type: "Dimension",
                    values: ["Month"]
                }));
            }
        },

        _loadMonthChart: async function (oPayload) {
            try {
                // sap.ui.core.BusyIndicator.show(0);
                // this.getBusyDialog();
                const oData = await this.ajaxReadWithJQuery("HM_GetCurrentYearBarChart", oPayload)
                console.log("month wise response:", oData);
                let aData = Array.isArray(oData) ? oData : oData.data;
                if (aData.length === 0) {
                    aData = this.switchForAllGraph("MONTH");
                }
                this.getView().setModel(new JSONModel({ data: aData }), "monthlyChartModel");
                this._bindMonthlyChart();
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog()

            } catch (err) {
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog()
                MessageToast.show("Failed to load monthly chart");
            }
        },
        

        _loadDayChart: async function (oPayload) {
            try {
                // sap.ui.core.BusyIndicator.show(0);
                // this.getBusyDialog();
                const oData = await this.ajaxReadWithJQuery("HM_GetCurrentMonthBarChart", oPayload)
                console.log("daily wise response:", oData);
                let aData = oData.results || [];
                if (aData.length === 0) {
                    aData = this.switchForAllGraph("DAY");
                }
                this.getView().setModel(new JSONModel({ data: aData }), "dailyChartModel");
                this._bindDailyChart();
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog();
            } catch (err) {
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog();
                MessageToast.show("Failed to load daily chart");
            };
        },

        _bindDailyChart: function () {
            const oVizFrame = this.byId("dailyBookingChart");
            if (!oVizFrame) return;

            const oDataset = new FlattenedDataset({
                dimensions: [{
                    name: "Day",
                    value: "{Date}"
                }],
                measures: [{
                    name: "Count",
                    value: "{Count}"
                }],
                data: {
                    path: "/data"
                }
            });
            oVizFrame.setModel(this.getView().getModel("dailyChartModel"));
            oVizFrame.setDataset(oDataset);
            oVizFrame.removeAllFeeds();

            oVizFrame.addFeed(new FeedItem({
                uid: "valueAxis",
                type: "Measure",
                values: ["Count"]
            }));

            oVizFrame.addFeed(new FeedItem({
                uid: "categoryAxis",
                type: "Dimension",
                values: ["Day"]
            }));
        },

        _loadStatusChart: async function (oPayload) {
            try {
                // sap.ui.core.BusyIndicator.show(0);
                // this.getBusyDialog();
                const oData = await this.ajaxReadWithJQuery("HM_GetCurrentYearStatusBarChart", oPayload);
                console.log("status wise response:", oData);
                const aData = Array.isArray(oData) ? oData : (oData.results || oData.data || []);
                if (aData.length === 0) {
                    aData = this.switchForAllGraph("STATUS");
                }
                this.getView().setModel(new JSONModel({ data: aData }), "statusChartModel");
                this._bindStatusChart();
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog()
            } catch (err) {
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog()
                MessageToast.show("Failed to load status chart");
            }
        },

        _bindStatusChart: function () {
            const oVizFrame = this.byId("statusBookingChart");
            if (!oVizFrame) return;
            const sChartType =
                this.getView().getModel("chartTypeModel").getProperty("/monthlyType");
            const oDataset = new FlattenedDataset({
                dimensions: [{
                    name: "Status",
                    value: "{Status}"
                }],
                measures: [{
                    name: "Count",
                    value: "{Count}"
                }],
                data: {
                    path: "/data"
                }
            });

            oVizFrame.setModel(this.getView().getModel("statusChartModel"));
            oVizFrame.setDataset(oDataset);
            oVizFrame.removeAllFeeds();

            oVizFrame.addFeed(new FeedItem({
                uid: "valueAxis",
                type: "Measure",
                values: ["Count"]
            }));

            oVizFrame.addFeed(new FeedItem({
                uid: "categoryAxis",
                type: "Dimension",
                values: ["Status"]
            }));
        },

        _loadPaymentTypeChart: async function (oPayload) {
            try {
                // sap.ui.core.BusyIndicator.show(0);
                // this.getBusyDialog();
                const oData = await this.ajaxReadWithJQuery("HM_GetCurrentYearPaymentTypeBarChart", oPayload)
                console.log("payment wise response:", oData);
                const aData = Array.isArray(oData) ? oData : oData.results || [];
                // if (aData.length === 0) {
                //     aData = this.switchForAllGraph("PAYMENT");
                // }
                this.getView().setModel(new JSONModel({ data: aData }), "paymentTypeChartModel");
                this._bindPaymentTypeChart();
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog()
            } catch (err) {
                // sap.ui.core.BusyIndicator.hide();
                // this.closeBusyDialog()
                MessageToast.show("Failed to load payment type chart");
            };
        },

        _bindPaymentTypeChart: function () {
            const oVizFrame = this.byId("paymentTypeChart");
            if (!oVizFrame) return;
            const oDataset = new FlattenedDataset({
                dimensions: [{
                    name: "PaymentType",
                    value: "{Status}"
                }],
                measures: [{
                    name: "Count",
                    value: "{Count}"
                }],
                data: {
                    path: "/data"
                }
            });
            oVizFrame.setModel(this.getView().getModel("paymentTypeChartModel"));
            oVizFrame.setDataset(oDataset);
            oVizFrame.removeAllFeeds();

            oVizFrame.addFeed(new FeedItem({
                uid: "valueAxis",
                type: "Measure",
                values: ["Count"]
            }));

            oVizFrame.addFeed(new FeedItem({
                uid: "categoryAxis",
                type: "Dimension",
                values: ["PaymentType"]
            }));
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

        ondayPieChart: function () {
            this.getView().getModel("chartTypeModel").setProperty("/daily", "pie");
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

        _loadCustomers: function () {
            return this.ajaxReadWithJQuery("HM_Customer", {}).then((oData) => {
                const aCustomers = Array.isArray(oData.Customers) ? oData.Customers : [];
                const mCustomerMap = {};
                aCustomers.forEach(c => { mCustomerMap[c.BookingID] = c.CustomerName || c.Name });
                this._mCustomerMap = mCustomerMap;
            })
                .catch(() => {
                    this._mCustomerMap = {};
                });
        },

        _getStartEndDate: function () {
            const sYear = this.byId("D_id_year").getValue();
            const sMonth = this.byId("D_id_month").getSelectedKey();

            if (!sYear || !sMonth) {
                return {};
            }
            const iYear = parseInt(sYear, 10);
            const iMonth = parseInt(sMonth, 10); // 1–12

            const monthStart = new Date(iYear, iMonth - 1, 1);
            const monthEnd = new Date(iYear, iMonth, 0);

            const yearStart = new Date(iYear, 0, 1);
            const yearEnd = new Date(iYear, 11, 31);

            const format = (d) =>
                d.getFullYear() + "-" +
                String(d.getMonth() + 1).padStart(2, "0") + "-" +
                String(d.getDate()).padStart(2, "0");

            return {
                monthStart: format(monthStart),
                monthEnd: format(monthEnd),
                yearStart: format(yearStart),
                yearEnd: format(yearEnd)
            };
        },
        onFilterChange:async function (oEvent) {
    const oDatePicker = oEvent.getSource();
    const sYear = oDatePicker.getValue();

    if (!sYear || sYear.length !== 4) {
        return;
    }

    const StartDate = `${sYear}-01-01`;
    const EndDate = `${sYear}-12-31`;

    let oMonthPayload = {
        BranchCode: this.oUserBranch,
        StartDate: StartDate,
        EndDate: EndDate
    };
    this.getBusyDialog();
    await this._loadMonthChart(oMonthPayload);
    this.closeBusyDialog()
},

        D_search: async function () {
            this.getBusyDialog();
            try {

                const aSelectedBranches = this.byId("D_id_BranchCode").getSelectedKeys();
                let aBranchesToUse = [];

                // If nothing selected → use all authorized branches
                if (!aSelectedBranches || aSelectedBranches.length === 0) {
                    aBranchesToUse = this._aUserBranches || [];
                } else {
                    aBranchesToUse = aSelectedBranches.filter(b =>
                        this._aUserBranches.includes(b)
                    );
                    if (aBranchesToUse.length === 0) {
                        MessageToast.show(this.i18nModel.getText("Unauthorizedbranchselected"));
                        return;
                    }
                }
                if (!aBranchesToUse.length) {
                    MessageToast.show(this.i18nModel.getText("Noauthorizedbranchesfound"));
                    return;
                }
                const sYear = this.byId("D_id_year").getValue();
                // const sMonth = this.byId("D_id_month").getSelectedKey();
                const oRange = this.byId("CD_id_BookingDate");


          const dFrom = oRange.getDateValue()
    ? this.Formatter.formatDate(oRange.getDateValue())
    : null;

const dTo = oRange.getSecondDateValue()
    ? this.Formatter.formatDate(oRange.getSecondDateValue())
    : null;

    let MonthStartDate=dFrom?.split("/").reverse().join("-");
    let MonthEndDate=dTo?.split("/").reverse().join("-");

    

                const oUserBranch = aBranchesToUse.includes("ALL") ? "" : aBranchesToUse.join(",");
                this.oUserBranch = aBranchesToUse.includes("ALL") ? "" : aBranchesToUse.join(",");


                let StartDate;
                let EndDate;
              

                if (sYear) {
                    const iYear = parseInt(sYear, 10);
                    if (sYear) {
                        StartDate = iYear + "-01-01";
                        EndDate = iYear + "-12-31";
                    }
                 
                }

                else {
                    StartDate = "2000-01-01";
                    EndDate = "2099-12-31";
                }

             
           
                let oMonthPayload = {
                    BranchCode: oUserBranch,
                    StartDate: StartDate,
                    EndDate: EndDate
                };
                let oStatusPayload = {
                    BranchCode: oUserBranch,
                    StartDate: MonthStartDate,
                    EndDate: MonthEndDate
                };
                let oDailyPayload = {
                    BranchCode: oUserBranch,
                    StartDate: MonthStartDate,
                    EndDate: MonthEndDate
                };
                let oPaymentPayload = {
                    BranchCode: oUserBranch,
                    StartDate: MonthStartDate,
                    EndDate: MonthEndDate
                };
                await Promise.all([
                    this._loadMonthChart(oMonthPayload),
                    this._loadDayChart(oDailyPayload),
                    this._loadStatusChart(oStatusPayload),
                    this._loadPaymentTypeChart(oPaymentPayload)
                ]);
            } catch (err) {
                MessageToast.show("Failed to load charts");
            } finally {
                // sap.ui.core.BusyIndicator.hide();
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
            // let aFiltered = aAllBranches.filter(b =>
            //     this._aUserBranches.includes(b.BranchID));
            this.getView().setModel(new JSONModel(aFiltered), "branchModel");
        },

        switchForAllGraph: function (sType) {
            switch (sType) {
                case "MONTH":
                    return [
                        { Month: "Jan", Count: 0 },
                        { Month: "Feb", Count: 0 },
                        { Month: "Mar", Count: 0 },
                        { Month: "Apr", Count: 0 },
                        { Month: "May", Count: 0 },
                        { Month: "Jun", Count: 0 },
                        { Month: "Jul", Count: 0 },
                        { Month: "Aug", Count: 0 },
                        { Month: "Sep", Count: 0 },
                        { Month: "Oct", Count: 0 },
                        { Month: "Nov", Count: 0 },
                        { Month: "Dec", Count: 0 }];
                case "DAY":
                    return Array.from({ length: 31 }, (_, i) => ({ Day: i + 1, Count: 0 }));
                case "STATUS":
                    return [
                        { Status: "New", Count: 0 },
                        { Status: "Assigned", Count: 0 },
                        { Status: "Completed", Count: 0 },
                        { Status: "Cancelled", Count: 0 },
                        { Status: "Confirmed", Count: 0 },
                        { Status: "Rejected", Count: 0 },
                    ];
                case "PAYMENT":
                    return [
                        { Status: "Per Day", Count: 0 },
                        { Status: "Per Month", Count: 0 },
                        { Status: "Per Year", Count: 0 }
                    ];
                default:
                    return [];
            }
        },

        onHome: function () {
            this.CommonLogoutFunction();
            this.getView().getModel("mainModel").setData({});
        },

        D_onPressClear: function () {
            const iMonth = new Date().getMonth() + 1;
            const iYear = new Date().getFullYear();
            this.byId("D_id_BranchCode").setSelectedKeys([]);
            this.byId("D_id_year").setValue(iYear);
            this.byId("D_id_month").setSelectedKey(iMonth);
        },
        AD_onPressEditDetails: function (oEvent) {

    // Get selected row binding context
    var oContext = oEvent.getSource().getBindingContext("HostelModel");

    if (!oContext) {
        return;
    }

    // Get selected row data
    var oSelectedData = oContext.getObject();

    // Get values
    var sEncodedID = oSelectedData.BookingID ? btoa(String(oSelectedData.BookingID)) : "";
    var sBranchCode = oSelectedData.BranchCode;

    // Navigate to Admin Details
    this.getOwnerComponent().getRouter().navTo("RouteAdminDetails", {
        sPath: encodeURIComponent(sEncodedID),
        from: "Dashboard",
        BranchCode: sBranchCode
    });
},

        onCardAction: function (oEvent) {
            const oParams = oEvent.getParameter("parameters");
            const sBookingID = oParams.BookingID;
            const sEncodedID = btoa(String(sBookingID));


            const sBranchCode = oParams.BranchCode;
               this.getOwnerComponent().getRouter().navTo("RouteAdminDetails", {
                sPath: encodeURIComponent(sEncodedID),
                from: "Dashboard",
                BranchCode:sBranchCode
            });

        },

        onClickFilterBar: function () {
            const oFilterBar = this.byId("D_id_FilterbarEmployee");
            const bVisible = oFilterBar.getVisible();
            oFilterBar.setVisible(!bVisible);
        },


    })
})