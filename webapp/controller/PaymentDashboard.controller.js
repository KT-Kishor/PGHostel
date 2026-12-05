sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/ui/core/Fragment",
    "sap/viz/ui5/controls/common/feeds/FeedItem",
    "../model/formatter"
], function (BaseController, JSONModel, MessageToast, Fragment, FeedItem, Formatter) {
    "use strict";

    const PAYMENT_CHART_COLORS = [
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
    const _getPaymentChartPalette = function (iCount) {
        const iSize = Math.max(iCount || 0, PAYMENT_CHART_COLORS.length);
        const aColors = PAYMENT_CHART_COLORS.slice(0, Math.min(iSize, PAYMENT_CHART_COLORS.length));
        for (let i = PAYMENT_CHART_COLORS.length; i < iSize; i++) {
            const nHue = (190 + i * 137.508) % 360;
            const nSaturation = i % 2 === 0 ? 68 : 58;
            const nLightness = i % 3 === 0 ? 38 : 46;
            aColors.push(_hslToHex(nHue, nSaturation, nLightness));
        }
        return aColors;
    };

    const _buildPaymentChartColorRules = function (aRows, sDimension, sField, aPalette) {
        return aRows.map((oRow, iIndex) => ({
            dataContext: { [sDimension]: oRow[sField] },
            displayName: oRow[sField],
            properties: { color: aPalette[iIndex], lineColor: aPalette[iIndex] }
        }));
    };

    // Define the initial default chart types as a constant for clarity and easy maintenance.
    const INITIAL_CHART_TYPES = {
        statusType: "column",
        monthlyType: "pie",
        customerType: "line",
        yearlyType: "bar",
        paymentBreakdownType: "bar",
        pendingByCustomerType: "column"
    };

    // Feed configuration per chart so pie uses size/color while cartesian
    // charts (column/bar/line) use valueAxis/categoryAxis.
    const INVOICE_CHART_CONFIGS = {
        status: {
            vizId: "donutChartStatus",
            property: "statusType",
            dimension: "Status",
            measures: ["Transaction Count"],
            pieMeasure: "Transaction Count"
        },
        monthly: {
            vizId: "lineChartMonthly",
            property: "monthlyType",
            dimension: "Month",
            measures: ["GST (INR)", "Total Value (INR)"],
            pieMeasure: "Invoice Count",
            // Total and GST stack into a single bar.
            typeMap: { column: "stacked_column", bar: "stacked_bar" }
        },
        daily: {
            vizId: "barChartCustomer",
            property: "customerType",
            dimension: "Day",
            measures: ["Invoice Count"],
            pieMeasure: "Invoice Count"
        },
        yearly: {
            vizId: "lineChartYearly",
            property: "yearlyType",
            dimension: "Year",
            measures: ["Total Value (INR)"],
            secondaryMeasures: ["Invoice Count"],
            pieMeasure: "Invoice Count"
        }
    };

    // Invoice statuses shown in the drill-down tables, in this fixed order.
    const INVOICE_STATUS_ORDER = ["Submitted", "Payment Partially", "Payment Received"];
    const INVOICE_STATUS_RANK = { "Submitted": 0, "Payment Partially": 1, "Payment Received": 2 };
    const INVOICE_STATUS_ALIASES = {
        "Invoice Sent": "Submitted",
        "Partially Paid": "Payment Partially",
        "Partial Payment": "Payment Partially"
    };
    const DEFAULT_STATUS_RANK = INVOICE_STATUS_ORDER.length;

    return BaseController.extend("sap.ui.com.project1.controller.PaymentDashboard", {
        Formatter: Formatter,

        _oGroupedInvoices: {},
        _aCurrentFilteredData: [],

        onInit: function () {
            const oChartData = {
                statusDistribution: [],
                monthlyValue: [],
                //customerTotals: [],
                dailyInvoiceCounts: [],
                yearlyTrend: [],
                paymentBreakdown: [],
                pendingByCustomer: [],
                // statusDistributionCreditNote: [],
                // monthlyValueCreditNote: []
            };
            this.getView().setModel(new JSONModel(oChartData), "chartData");
            this.getView().setModel(new JSONModel([]), "customers");
            this.getView().setModel(new JSONModel({ filterSuffix: "" }), "headerModel");
            this.getView().setModel(new JSONModel({
                monthlyPalette: _getPaymentChartPalette(0),
                dailyPalette: _getPaymentChartPalette(0),
                dailyRules: [],
                yearlyPalette: _getPaymentChartPalette(0),
                yearlyRules: []
            }), "chartColorModel");
            this.getView().setModel(new JSONModel(), "invoiceChartTypeModel");
            this.byId("barChartCustomer").getDataset().setContext([
                "Invoice Value (INR)",
                "GST (INR)"
            ]);
            this._resetInvoiceCharts();
            this.getOwnerComponent().getRouter().getRoute("RouteHostelDashboard").attachPatternMatched(this._onObjectMatched, this);
        },
        _loadBranchCode: async function () {
            try {
                const oExistingModel = this.getOwnerComponent().getModel("LoginModel").getData();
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
                } else if (oExistingModel.Role === "SuperAdmin" ) {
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
        _onObjectMatched: async function (oEvent) {
            this.getBusyDialog();
            var LoginFunction = await this.commonLoginFunction("PaymentDashboard");
            if (!LoginFunction) return;

            // Get logged in user info
            const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            if (oLoginModel) {
                this._oLoggedInUser = oLoginModel.getData();
            } else {
                this._oLoggedInUser = {};
            }
            this._fromRoute = oEvent.getParameter("arguments").from;

            await this._loadBranchCode();
            this._buildBranchMap();

            var oVizFrame = this.getView().byId("donutChartStatus");

            this._resetInvoiceCharts();
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
            this.getView().getModel("LoginModel").setProperty("/HeaderName", this.i18nModel.getText("hostelDashboard"));
            this.byId("donutChartStatus").vizSelection([], { clearSelection: true });

            if (this._pPopover) {
                this._pPopover.then(oPopover => oPopover.close());
            }

            // if (this._pPopoverCreditNote) {
            //     this._pPopoverCreditNote.then(oPopover => oPopover.close());
            // }

            var legendPosition = sap.ui.Device.system.phone ? "left" : "right";
            oVizFrame.setVizProperties({
                legend: {
                    visible: false,
                    position: legendPosition
                }
            });

            this.onClearFilters();
            this.readInvoiceData();
        },

        readInvoiceData: async function () {
            try {
                this.getBusyDialog()

                // Prepare filters based on role
                let invoiceFilters = {};
                // let creditNoteFilters = {};

                // If user is not SuperAdmin, filter by allowed branches
                if (this._oLoggedInUser?.Role !== "SuperAdmin" && this._allowedBranches) {
                    invoiceFilters.BranchCode = this._allowedBranches;
                    // creditNoteFilters.BranchCode = this._allowedBranches;

                    // If user is Admin with specific role
                    if (this._oLoggedInUser?.Role === "Admin") {
                        invoiceFilters.Role = "Admin";
                        // creditNoteFilters.Role = "Admin";
                    }
                }

                const oData = await this.ajaxReadWithJQuery("HM_ManageInvoice", invoiceFilters);
                // const CreditNote = await this.ajaxReadWithJQuery("CreditNote", creditNoteFilters);

                this.rawInvoiceData = Array.isArray(oData.data) ? oData.data : [oData.data];
                // this.creditNotesData = Array.isArray(CreditNote.data) ? CreditNote.data : [CreditNote.data];
                // this.creditNotesData = [];

                // // Merge logic for Hostel Invoices
                // this.rawInvoiceData = this.rawInvoiceData.map(invoice => {
                //     const matchedNotes = this.creditNotesData.filter(cn => cn.InvNo === invoice.InvNo);
                //     invoice.CCInvNo = matchedNotes[0]?.CCInvNo || "";

                //     if (invoice.Currency === "INR") {
                //         var matchedNotesTotal = matchedNotes.reduce((sum, cn) => sum + Number(cn.TotalAmount || 0), 0);
                //     } else {
                //         var matchedNotesTotal = matchedNotes.reduce((sum, cn) => sum + Number(cn.TotalAmount || 0), 0);
                //     }

                //     const creditNotesInINR = invoice.Currency === "INR" ?
                //         matchedNotesTotal :
                //         matchedNotes.reduce((sum, cn) => sum + Number(cn.AmountInINR || 0), 0);

                //     return {
                //         ...invoice,
                //         CreditNotes: matchedNotes,
                //         CreditNotesTotal: matchedNotesTotal,
                //         TotalAmount: Number(invoice.TotalAmount || 0),
                //         AmountInINR: Number(invoice.AmountInINR || 0) - creditNotesInINR,
                //         CreditNotesTotalInINR: creditNotesInINR || 0
                //     };
                // });
                this.rawInvoiceData = this.rawInvoiceData.map(invoice => ({
                    ...invoice,
                    TotalAmount: Number(invoice.TotalAmount || 0),
                    AmountInINR: Number(invoice.AmountInINR || 0)
                }));


                const uniqueCustomers = [...new Set(this.rawInvoiceData.map(item => item.CustomerName))];
                this.getView().getModel("customers").setData(uniqueCustomers.map(c => ({ key: c, text: c })));

                const today = new Date();
                let year = today.getFullYear();
                let month = today.getMonth() + 1;

                // Determine financial year
                let financialYear;
                if (month < 4) {
                    financialYear = (year - 1) + "-" + year;
                } else {
                    financialYear = year + "-" + (year + 1);
                }

                this.byId("yearFilter").setValue(financialYear);
                this.InvoicePaymentDetail = await this.ajaxReadWithJQuery("HM_InvoicePaymentDetail");
                this.onFilterChange();
            } catch (error) {
                MessageToast.show(error.message || this.i18nModel.getText("technicalError"));
                this.closeBusyDialog()
            }
        },

        onDateRangeselection: function () {
            const oYearFilter = this.byId("yearFilter");
            oYearFilter.setValue("");
        },

        onNavBack: function () {
            if(this._fromRoute==="TilePage"){
                var oRouter = this.getOwnerComponent().getRouter();
                     oRouter.navTo("TilePage", {}, true);
            }else{
               var oRouter = this.getOwnerComponent().getRouter();
               oRouter.navTo("RouteManageInvoice",{
                sPath:"TilePage"
                      });
                 }
        },
        onHome: function () {
            this.CommonLogoutFunction();
        },
        onchangeFY: function (oEvent) {
            // get selected year from DatePicker
            const sYear = oEvent.getSource().getValue();
            if (!sYear) return;

            const year = parseInt(sYear, 10);

            // Financial Year = selectedYear - (selectedYear+1)
            const financialYear = year + "-" + (year + 1);

            // set back to DatePicker as string
            this.byId("yearFilter").setValue(financialYear);
        },

        onFilterChange: function () {
            if (!this.rawInvoiceData) return;
            this.getBusyDialog()

            setTimeout(() => {
                try {
                    const invoiceDataCopy = JSON.parse(JSON.stringify(this.rawInvoiceData));
                    // const creditNotesCopy = JSON.parse(JSON.stringify(this.creditNotesData));

                    const oCustomerFilter = this.byId("customerFilter");
                    const oYearFilter = this.byId("yearFilter");
                    const oDateRange = this.byId("DashI_id_Date");
                    const aSelectedBranches = this.byId("branchFilter").getSelectedKeys();
                    const aSelectedCustomers = oCustomerFilter.getSelectedKeys();

                    let sSelectedYear = oYearFilter.getValue();
                    let dFrom = oDateRange.getDateValue();
                    let dTo = oDateRange.getSecondDateValue();

                    if (sSelectedYear) {
                        oDateRange.setValue("");
                        dFrom = null;
                        dTo = null;
                    }

                    // Use the copy (NEVER rawInvoiceData)
                    let aFilteredData = invoiceDataCopy.filter(item => {
                        const invoiceDate = new Date(item.InvoiceDate);
                        let bCustomerMatch = aSelectedCustomers.length === 0 || aSelectedCustomers.includes(item.CustomerName);
                        let bBranchMatch = aSelectedBranches.length === 0 || aSelectedBranches.includes(item.BranchCode);

                        let bDateMatch = true;
                        if (dFrom && dTo) {
                            const dEndDate = new Date(dTo);
                            dEndDate.setDate(dEndDate.getDate() + 1);
                            bDateMatch = invoiceDate >= dFrom && invoiceDate < dEndDate;
                        } else if (sSelectedYear) {
                            const fyStart = new Date(parseInt(sSelectedYear), 3, 1);
                            const fyEnd = new Date(parseInt(sSelectedYear) + 1, 2, 31, 23, 59, 59);
                            bDateMatch = invoiceDate >= fyStart && invoiceDate <= fyEnd;
                        }
                        return bCustomerMatch && bBranchMatch && bDateMatch;
                    });
                    

                    // 2. Map Branch Names (for Tooltips/Labels)
                    aFilteredData.forEach(item => {
                        item.BranchName = (this._branchMap && this._branchMap[item.BranchCode]) || item.BranchCode || "Unknown";
                    });

                    this._aCurrentFilteredData = aFilteredData;

                    // const creditInvNos = aFilteredData.map(cn => cn.InvNo);
                    // const aFilterDataCreditNote = creditNotesCopy.filter(inv =>
                    //     creditInvNos.includes(inv.InvNo)
                    // );

                    // this._aCurrentFilteredDataCreditNote = aFilterDataCreditNote;

                    // 3. Updated Yearly Trend Logic (Adding Branch Filter here too)
                    let aYearlyTrendData = invoiceDataCopy.filter(invoice => {
                        let bCust = aSelectedCustomers.length === 0 || aSelectedCustomers.includes(invoice.CustomerName);
                        let bBran = aSelectedBranches.length === 0 || aSelectedBranches.includes(invoice.BranchCode);
                        return bCust && bBran;
                    });
                    aYearlyTrendData.forEach(item => {
                        item.BranchName = (this._branchMap && this._branchMap[item.BranchCode]) || item.BranchCode || "Unknown";
                    });


                    //title header logic start here
                    let sBranchName = "";
                    let sCustomerName = "";

                    if (aSelectedBranches.length === 1) {
                        sBranchName = (this._branchMap && this._branchMap[aSelectedBranches[0]]) || aSelectedBranches[0];
                    }

                    if (aSelectedCustomers.length === 1) {
                        sCustomerName = aSelectedCustomers[0];
                        if (!sBranchName && aFilteredData.length > 0) {
                            const sBranchCode = aFilteredData[0].BranchCode;
                            sBranchName = (this._branchMap && this._branchMap[sBranchCode]) || sBranchCode;
                        }
                    }

                    // 🔥 Step 1: Ek simple suffix banayein
                    let sSuffix = "";
                    if (sBranchName && sCustomerName) sSuffix = ` - ${sBranchName} - ${sCustomerName}`;
                    else if (sBranchName) sSuffix = ` - ${sBranchName}`;
                    else if (sCustomerName) sSuffix = ` - ${sCustomerName}`;

                    // 🔥 Step 2: Saare titles JS mein hi ready kar lein (Performance Boost)
                    const oHeaderData = {
                        statusTitle: "Invoice Status Distribution" + sSuffix,
                        monthlyTitle: "Monthly Revenue Trend" + sSuffix,
                        customerTitle: "Customer Totals" + sSuffix,
                        yearlyTitle: "Yearly Revenue Trend" + sSuffix,
                        pendingTitle: "Top 5 Pending Payments" + sSuffix,
                        filterSuffix: sSuffix // Popovers/Dialogs ke liye
                    };

                    // 🔥 Step 3: Direct pure object ko model mein set karein
                    this.getView().getModel("headerModel").setData(oHeaderData);

                    // this._aggregateAndSetAllChartData(aFilteredData, aYearlyTrendData, []);
                    this._aYearlyTrendData = aYearlyTrendData;  
                    this._aggregateAndSetAllChartData(aFilteredData, aYearlyTrendData);


                } catch (error) {
                    MessageToast.show(this.i18nModel.getText("commonErrorMessage"));
                } finally {
                    this.closeBusyDialog()
                }
            }, 100);
        },

        // --- HELPER to get INR value. Refactored to be reusable --
        _getInrValue: function (item) {
            if (!item) return 0;

            const currency = item.Currency || "";
            const status = item.Status || "";
            const conversionRate = parseFloat(item.ConversionRate) || 1;

            let amount = 0;

            // ---------------------------
            // 1️⃣ Status Based Amount Logic
            // ---------------------------
            if (status === "Submitted" || status === "Invoice Sent" || status === "Payment Received") {
                // If invoice is fully billed / submitted
                amount = (currency === "INR")
                    ? parseFloat(item.TotalAmount) || 0
                    : parseFloat(item.AmountInINR) || parseFloat(item.TotalAmount) || 0;
            } else if (status === "Payment Partially") {
                // Partial payments use Due Amount for foreign currency
                amount = (currency === "INR")
                    ? parseFloat(item.DueAmount || item.TotalAmount) || 0
                    : parseFloat(item.DueAmount) || parseFloat(item.AmountInINR) || 0;
            } else {
                // Other statuses → fallback logic
                amount = parseFloat(item.DueAmount || item.TotalAmount) || 0;
            }

            // ---------------------------
            // 2️⃣ Final Conversion to INR
            // ---------------------------
            if (currency === "INR") {
                return amount; // no conversion needed
            }

            const amountInINR = parseFloat(item.AmountInINR) || 0;

            // If backend already sent INR → use that  
            if (amountInINR > 0) {
                return amountInINR;
            }

            // Otherwise convert manually  
            return amount * conversionRate;
        },

        _convertToInr: function (value, item) {
            const numValue = parseFloat(value || 0);
            if (item.Currency === "INR" || !item.ConversionRate) {
                return numValue;
            }
            const conversionRate = parseFloat(item.ConversionRate);
            return numValue * conversionRate;
        },

        // _aggregateAndSetAllChartData: function (aFilteredData, aYearlyTrendData, aFilterDataCreditNote) {
        _aggregateAndSetAllChartData: function (aFilteredData, aYearlyTrendData) {

            const AllFilteredData = aFilteredData || [];

            //---------------------------------------------------------------------
            // 1️⃣ Monthly Values (Apr–Mar Financial Year)
            //---------------------------------------------------------------------
            const monthlyValue = aFilteredData.reduce((acc, item) => {
                if (!item.InvoiceDate) return acc;

                const date = new Date(item.InvoiceDate);
                if (Number.isNaN(date.getTime())) return acc;

                const key = `${date.getFullYear()}-${date.getMonth()}`;

                if (!acc[key]) {
                    acc[key] = { totalAmountInINR: 0, gstAmountInINR: 0, count: 0 };
                }

                acc[key].count += 1;

                acc[key].totalAmountInINR += item.Currency === "INR"
                    ? Number(item.TotalAmount || 0)
                    : Number(item.AmountInINR || 0);

                acc[key].gstAmountInINR += this._convertToInr(item.CGST, item)
                    + this._convertToInr(item.SGST, item)
                    + this._convertToInr(item.IGST, item);

                return acc;
            }, {});

            //---------------------------------------------------------------------
            // 2️⃣ Customer Totals
            //---------------------------------------------------------------------
            const today = new Date();
            const year = today.getFullYear();
            const month = String(today.getMonth() + 1).padStart(2, "0");
            const currentMonth = `${year}-${month}`;

            const monthLabel = today.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric"
            });

            this.getView().getModel("headerModel")
                .setProperty("/dailyInvoiceMonth", monthLabel);
            const bookingsByDay = new Map();

            aYearlyTrendData.forEach(invoice =>  {
                const bookingId = String(invoice.BookingID ?? "").trim();
                const day = String(invoice.InvoiceDate ?? "").match(/^\d{4}-\d{2}-\d{2}/)?.[0];

                //if (!bookingId || !day) return;
                if (!bookingId || !day || !day.startsWith(`${currentMonth}-`)) return;

                if (!bookingsByDay.has(day)) {
                    bookingsByDay.set(day, new Map());
                }

                const amountInINR = invoice.Currency === "INR"
                    ? Number(invoice.TotalAmount || 0)
                    : Number(invoice.AmountInINR || 0);

                const gstInINR = this._convertToInr(invoice.CGST, invoice)
                    + this._convertToInr(invoice.SGST, invoice)
                    + this._convertToInr(invoice.IGST, invoice);

                bookingsByDay.get(day).set(bookingId, {
                    invoice,
                    amountInINR,
                    gstInINR
                });
            });

          const dailyInvoiceCounts = Array.from(bookingsByDay)
            .sort(([dayA], [dayB]) => dayA.localeCompare(dayB))
            .map(([day, bookings]) => {
                const [year, month, date] = day.split("-");
                const dayNumber = Number(date);
                const suffix = dayNumber >= 11 && dayNumber <= 13
                    ? "th"
                    : ({ 1: "st", 2: "nd", 3: "rd" }[dayNumber % 10] || "th");

                const monthShort = new Date(Number(year), Number(month) - 1, 1)
                    .toLocaleDateString("en-US", { month: "short" });

                const dailyInvoices = Array.from(bookings.values());
                const gstAmountInINR = dailyInvoices.reduce(
                    (sum, invoice) => sum + invoice.gstInINR,
                    0
                );
                

                return {
                    day: `${month}-${date}-${year}`,
                    dayLabel: `${monthShort} ${dayNumber}${suffix}`,
                    count: dailyInvoices.length,
                    totalAmountInINR: dailyInvoices.reduce(
                        (sum, invoice) => sum + invoice.amountInINR, 0
                    ),
                    invoices: dailyInvoices.map(({ invoice }) => invoice),
                    gstAmountInINR,
                    gstAmountDisplay: gstAmountInINR.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2
                    })
                };
            });

            //---------------------------------------------------------------------
            // 3️⃣ Yearly Trend (Apr–Mar)
            //---------------------------------------------------------------------
            const yearlyTrend = aYearlyTrendData.reduce((acc, item) => {
                const d = new Date(item.InvoiceDate);
                if (isNaN(d)) return acc;

                const year = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
                const fyLabel = `${year}-${year + 1}`;

                if (!acc[fyLabel]) {
                    acc[fyLabel] = { totalAmountInINR: 0, count: 0 };
                }

                if (item.Currency === "INR") {
                    var TotalAmount = parseFloat(item.TotalAmount || 0) //- parseFloat(item.CreditNotesTotal || 0);
                } else {
                    var TotalAmount = parseFloat(item.AmountInINR || 0);
                }

                acc[fyLabel].totalAmountInINR += TotalAmount;
                acc[fyLabel].count++;

                return acc;
            }, {});

            //---------------------------------------------------------------------
            // 4️⃣ Pending / Outstanding Amount per Customer
            //---------------------------------------------------------------------
            const pendingStatuses = ["Submitted", "Invoice Sent", "Payment Partially"];
            const pendingByCustomer = aFilteredData
                .filter(item => pendingStatuses.includes(item.Status))
                .reduce((acc, item) => {
                    // const due = parseFloat(item.DueAmount || item.TotalAmount || 0);
                    // const cn = parseFloat(item.CreditNotesTotal || 0);
                    // let amount = due - cn;
                    const due = parseFloat(item.DueAmount || item.TotalAmount || 0);
                    let amount = due;


                    // Convert to INR
                    if (item.Currency !== "INR") {
                        amount *= parseFloat(item.ConversionRate || 1);
                    }

                    acc[item.CustomerName] = (acc[item.CustomerName] || 0) + amount;
                    return acc;
                }, {});

            //---------------------------------------------------------------------
            // 5️⃣ Status-wise totals + Grouped Invoice Container
            //---------------------------------------------------------------------
            const bookingsByStatus = new Map();

            aFilteredData.forEach(invoice => {
                const bookingId = String(invoice.InvNo ?? "").trim();
                let status = String(invoice.Status ?? "").trim();

                if (!bookingId || !status) return;

                if (status === "Partially Paid" || status === "Partial Payment") {
                    status = "Payment Partially";
                }

                if (!bookingsByStatus.has(status)) {
                    bookingsByStatus.set(status, new Map());
                }

                bookingsByStatus.get(status).set(bookingId, invoice);
            });

            this._oGroupedInvoices = Object.fromEntries(
                Array.from(bookingsByStatus, ([status, bookings]) => [
                    status,
                    Array.from(bookings.values())
                ])
            );

            //---------------------------------------------------------------------
            // 6️⃣ Payment Breakdown (GST, TDS, Credit Notes)
            //---------------------------------------------------------------------
            const paymentBreakdown = aFilteredData.reduce((acc, item) => {
                const customer = item.CustomerName;

                // if (!acc[customer]) {
                //     acc[customer] = {
                //         taxableAmount: 0,
                //         gstAmount: 0,
                //         tdsAmount: 0,
                //         // CreditNotesTotalAmount: 0,       
                //         invoices: []
                //     };
                // }
                acc[customer] = {
                    taxableAmount: 0,
                    gstAmount: 0,
                    tdsAmount: 0,
                    invoices: []
                };


                this.rawInvoiceData = this.rawInvoiceData.map(invoice => ({
                    ...invoice,
                    TotalAmount: Number(invoice.TotalAmount || 0),
                    AmountInINR: Number(invoice.AmountInINR || 0)
                }));


                const gst = this._convertToInr(item.CGST, item) +
                    this._convertToInr(item.SGST, item) +
                    this._convertToInr(item.IGST, item);

                acc[customer].taxableAmount += this._convertToInr(item.SubTotalInGST, item);
                acc[customer].gstAmount += gst;
                acc[customer].tdsAmount += this._convertToInr(item.IncomeTax, item);

                // Credit Notes INR
                // const cnInr = item.Currency === "INR"
                //     ? Number(item.CreditNotesTotal || 0)
                //     : Number(item.CreditNotesTotal * parseFloat(item.ConversionRate || 1));

                // acc[customer].CreditNotesTotalAmount += cnInr;

                acc[customer].invoices.push({
                    InvNo: item.InvNo,
                    SubTotalInGST: this._convertToInr(item.SubTotalInGST, item),
                    gstAmount: gst,
                    IncomeTax: this._convertToInr(item.IncomeTax, item),
                    totalAmountInINR: this._getInrValue(item),
                    BookingID: item.BookingID,
                });


                return acc;
            }, {});

            //---------------------------------------------------------------------
            // 7️⃣ Determine Financial Year Start
            //---------------------------------------------------------------------
            const getFY = (d) => d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
            let fyStartYear = new Date().getFullYear();

            if (aFilteredData.length > 0) {
                const minDate = aFilteredData
                    .map(i => new Date(i.InvoiceDate))
                    .filter(d => !isNaN(d))
                    .sort((a, b) => a - b)[0];

                fyStartYear = minDate ? getFY(minDate) : getFY(new Date());
            }

            //---------------------------------------------------------------------
            // 8️⃣ Monthly Aggregation Format (Apr–Mar)
            //---------------------------------------------------------------------
            const monthNames = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
            const formattedMonthly = monthNames.map((name, idx) => {
                const realMonth = (idx + 3) % 12;
                const year = realMonth >= 3 ? fyStartYear : fyStartYear + 1;

                const totals = monthlyValue[`${year}-${realMonth}`];

                return {
                    month: `${name}-${year}`,
                    totalAmountInINR: totals?.totalAmountInINR ?? 0,
                    gstAmountInINR: totals?.gstAmountInINR ?? 0,
                    count: totals?.count ?? 0
                };
            });

            //---------------------------------------------------------------------
            // 9️⃣ Customer Totals (Sorted)
            //---------------------------------------------------------------------
            // const formattedCustomerTotals = Object.entries(customerTotals)
            //     .map(([name, total]) => ({ customerName: name, totalAmountInINR: total }))
            //     .sort((a, b) => b.totalAmountInINR - a.totalAmountInINR);

            //---------------------------------------------------------------------
            // 🔟 Yearly Trend Sorted
            //---------------------------------------------------------------------
            const formattedYearlyTrend = Object.entries(yearlyTrend)
                .map(([fy, obj]) => ({ year: fy, ...obj }))
                .sort((a, b) => a.year.localeCompare(b.year));

            //---------------------------------------------------------------------
            // 1️⃣1️⃣ Pending Top 5
            //---------------------------------------------------------------------
            const formattedPending = Object.entries(pendingByCustomer)
                .map(([name, amt]) => ({ customerName: name, pendingAmountInINR: amt }))
                .sort((a, b) => b.pendingAmountInINR - a.pendingAmountInINR)
                .slice(0, 5);

            //---------------------------------------------------------------------
            // 1️⃣2️⃣ Status Distribution
            //---------------------------------------------------------------------
            const formattedStatus = Object.entries(this._oGroupedInvoices).map(
                ([status, invoices]) => ({
                    status,
                    count: invoices.length
                })
            );

            //---------------------------------------------------------------------
            // 1️⃣3️⃣ Payment Breakdown Final Formatting
            //---------------------------------------------------------------------
            let formattedPaymentBreakdown = Object.entries(paymentBreakdown).map(([name, values]) => ({
                customerName: name,
                taxableAmount: values.taxableAmount || values.invoices.reduce((s, i) => s + i.totalAmountInINR, 0),
                gstAmount: values.gstAmount,
                tdsAmount: values.tdsAmount,
                invoices: values.invoices
            }));


            //---------------------------------------------------------------------
            // 1️⃣4️⃣ Credit Note Aggregation (Status + Monthly)
            //---------------------------------------------------------------------
            // const statusAmountsCreditNote = {};
            // this._oGroupedInvoicesCreditNote = {};

            // aFilterDataCreditNote.forEach(item => {
            //     const status = item.Status || "Unknown";

            //     if (!this._oGroupedInvoicesCreditNote[status]) {
            //         this._oGroupedInvoicesCreditNote[status] = [];
            //     }

            //     let totalAmountInINR = item.Currency === "INR"
            //         ? Number(item.TotalAmount || 0)
            //         : Number(item.AmountInINR || item.TotalAmount || 0);

            //     this._oGroupedInvoicesCreditNote[status].push({
            //         InvNo: item.InvNo,
            //         TotalAmountINR: totalAmountInINR,
            //         OriginalItem: item
            //     });

            //     statusAmountsCreditNote[status] = (statusAmountsCreditNote[status] || 0) + totalAmountInINR;
            // });

            // const formattedStatusCreditNote = Object.entries(statusAmountsCreditNote)
            //     .map(([st, amt]) => ({ status: st, totalAmountInINR: amt }));

            // //-----------------------------------------------------------
            // // Monthly Credit Note
            // //-----------------------------------------------------------
            // const monthlyValueCreditNote = aFilterDataCreditNote.reduce((acc, item) => {
            //     const d = new Date(item.InvoiceDate);
            //     if (isNaN(d)) return acc;

            //     const month = d.getMonth();
            //     acc[month] = (acc[month] || 0) + this._getInrValue(item);
            //     return acc;
            // }, {});

            // const formattedMonthlyCreditNote = monthNames.map((name, idx) => {
            //     const realMonth = (idx + 3) % 12;
            //     const year = realMonth >= 3 ? fyStartYear : fyStartYear + 1;

            //     return {
            //         month: `${name}-${year}`,
            //         totalAmountInINR: monthlyValueCreditNote[realMonth] || 0
            //     };
            // });

            //---------------------------------------------------------------------
            // 1️⃣5️⃣ SET FINAL MODEL DATA
            //---------------------------------------------------------------------
            this.getView().getModel("chartData").setData({
                statusDistribution: formattedStatus,
                monthlyValue: formattedMonthly,
                //customerTotals: formattedCustomerTotals,
                dailyInvoiceCounts: dailyInvoiceCounts,
                yearlyTrend: formattedYearlyTrend,
                paymentBreakdown: formattedPaymentBreakdown,
                pendingByCustomer: formattedPending,
                // statusDistributionCreditNote: formattedStatusCreditNote,
                // monthlyValueCreditNote: formattedMonthlyCreditNote
            });

            this._formattedPaymentBreakdown = formattedPaymentBreakdown;

            const aDailyPalette = _getPaymentChartPalette(dailyInvoiceCounts.length);
            const aYearlyPalette = _getPaymentChartPalette(formattedYearlyTrend.length);
            this.getView().getModel("chartColorModel").setData({
                monthlyPalette: _getPaymentChartPalette(formattedMonthly.length),
                dailyPalette: aDailyPalette,
                dailyRules: _buildPaymentChartColorRules(dailyInvoiceCounts, INVOICE_CHART_CONFIGS.daily.dimension, "dayLabel", aDailyPalette),
                yearlyPalette: aYearlyPalette,
                yearlyRules: _buildPaymentChartColorRules(formattedYearlyTrend, INVOICE_CHART_CONFIGS.yearly.dimension, "year", aYearlyPalette)
            });
        },

        // --- EVENT HANDLERS FOR CHART SELECTIONS ---
        _normalizeInvoiceStatus: function (sStatus) {
            const s = String(sStatus || "").trim();
            return Object.prototype.hasOwnProperty.call(INVOICE_STATUS_ALIASES, s)
                ? INVOICE_STATUS_ALIASES[s]
                : s;
        },

        _getInvoiceStatusRank: function (sStatus) {
            return Object.prototype.hasOwnProperty.call(INVOICE_STATUS_RANK, sStatus)
                ? INVOICE_STATUS_RANK[sStatus]
                : DEFAULT_STATUS_RANK;
        },

        getInvoiceStatusGroupHeader: function (oGroup) {
            const vKey = (oGroup && oGroup.key !== undefined && oGroup.key !== null) ? String(oGroup.key) : "";
            const iRank = parseInt(vKey, 10);
            const sLabel = (!isNaN(iRank) && INVOICE_STATUS_ORDER[iRank]) || vKey;
            return this.getStyledGroupHeader({ key: sLabel });
        },

        _clearChartSelection: function (oEvent) {
            const oVizFrame = oEvent.getSource();
            if (oVizFrame && typeof oVizFrame.vizSelection === "function") {
                try {
                    oVizFrame.vizSelection([], { clearSelection: true });
                } catch (e) {
                    // VizFrame may not be ready; selection will clear on next render
                }
            }
        },

        onStatusChartSelect: function (oEvent) {
            const oSelectedData = oEvent.getParameter("data")[0].data;
            if (!oSelectedData || !oSelectedData.Status) return;

            const sStatus = oSelectedData.Status;
            let aInvoicesForStatus = this._oGroupedInvoices[sStatus] || [];
            aInvoicesForStatus = aInvoicesForStatus.slice().sort((a, b) => {
                const dA = new Date(b.InvoiceDate);
                const dB = new Date(a.InvoiceDate);
                return dB - dA; // latest first
            });

            const oView = this.getView();
            if (!this._pPopover) {
                this._pPopover = Fragment.load({
                    id: oView.getId(),
                    name: "sap.ui.com.project1.fragment.InvoiceListPopover",
                    controller: this
                }).then(oPopover => {
                    oView.addDependent(oPopover);
                    return oPopover;
                });
            }

            this._pPopover.then(oPopover => {
                oPopover.setModel(new JSONModel({
                    status: sStatus,
                    count: aInvoicesForStatus.length,
                    invoices: aInvoicesForStatus,
                    AllTotalAmount: aInvoicesForStatus.reduce((sum, inv) => {
                        let amount = 0;
                        if (inv.Currency === "INR") {
                            amount = parseFloat(inv.TotalAmount || 0);
                        } else {
                            amount = parseFloat(inv.AmountInINR || 0);
                        }
                        return sum + amount;
                    }, 0)
                }), "popoverData");

                // Open popover near the clicked element
                oPopover.open(oEvent.getParameter("data")[0].target);
                this._clearChartSelection(oEvent);
            });
        },

        /* onStatusChartSelectCreditNote: function (oEvent) {
            const oSelectedData = oEvent.getParameter("data")[0].data;
            if (!oSelectedData || !oSelectedData.Status) return;

            const sStatus = oSelectedData.Status;
            let aOriginalInvoices = (this._oGroupedInvoicesCreditNote[sStatus] || []).map(i => i.OriginalItem);

            // Sort OriginalItems directly
            aOriginalInvoices = aOriginalInvoices.sort((a, b) => {
                const dA = new Date(a.InvoiceDate);
                const dB = new Date(b.InvoiceDate);
                return dB - dA; // latest first
            });

            const oView = this.getView();
            if (!this._pPopoverCreditNote) {
                this._pPopoverCreditNote = Fragment.load({
                    id: oView.getId(),
                    name: "sap.ui.com.project1.fragment.CreditNoteListPopover",
                    controller: this
                }).then(oPopover => {
                    oView.addDependent(oPopover);
                    return oPopover;
                });
            }

            this._pPopoverCreditNote.then(oPopover => {
                oPopover.setModel(new JSONModel({
                    status: sStatus,
                    invoices: aOriginalInvoices,
                    AllTotalAmount: aOriginalInvoices.reduce((sum, inv) => {
                        let amount = 0;
                        if (inv.Currency === "INR") {
                            amount = parseFloat(inv.TotalAmount || 0);
                        } else {
                            amount = parseFloat(inv.AmountInINR || 0);
                        }
                        return sum + amount;
                    }, 0)
                }), "popoverData");

                // Set dynamic title combining i18n text and status
                const sTitlePrefix = this.i18nModel.getText("invoiceFor");
                oPopover.setTitle(`${sTitlePrefix} ${sStatus}`);

                // Open popover near the clicked element
                oPopover.open(oEvent.getParameter("data")[0].target);
            });
        }, */

       /*  onPressCreditNoteInvoice: function (oEvent) {
            const oContext = oEvent.getSource().getBindingContext("popoverData");
            if (!oContext) return MessageToast.show("No data found for this row.");

            const oRowData = oContext.getObject();
            if (!oRowData.InvNo) return MessageToast.show("No Invoice details found for this credit note.");

            this.getRouter().navTo("RouteCreditNoteDetails", {
                sPath: encodeURIComponent(oRowData.CCInvNo),
                dash: "PaymentDashboard"
            });
        }, */

        onPaymentBreakdownSelect: function (oEvent) {
            const oSelectedData = oEvent.getParameter("data")[0].data;
            if (!oSelectedData || !oSelectedData.Customer) return;

            const sCustomerName = oSelectedData.Customer;

            // Find the customer data from the formatted payment breakdown
            const oCustomerData = this._formattedPaymentBreakdown.find(item =>
                item.customerName === sCustomerName
            );

            if (!oCustomerData || !oCustomerData.invoices) {
                console.warn(`No invoice data found for customer: ${sCustomerName}`);
                return;
            }

            const aInvoices = oCustomerData.invoices;

            if (!this.pPaymentDetailsDialog) {
                this.pPaymentDetailsDialog = Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.PaymentBreakdownDetails",
                    controller: this
                });
            }

            this.pPaymentDetailsDialog.then(oDialog => {
                oDialog.setModel(new JSONModel({
                    customerName: sCustomerName,
                    count: aInvoices.length,
                    invoices: aInvoices,
                    AllTotalAmount: aInvoices.reduce((sum, inv) => {
                        return sum + parseFloat(inv.totalAmountInINR || 0);
                    }, 0)
                }), "dialogData");

                this.getView().addDependent(oDialog);
                oDialog.open();
                this._clearChartSelection(oEvent);
            });
        },

        onPendingCustomerSelect: async function (oEvent) {
            const oSelectedData = oEvent.getParameter("data")[0].data;
            if (!oSelectedData || !oSelectedData.Customer) return;

            const sCustomerName = oSelectedData.Customer;
            const aPendingStatuses = ["Submitted", "Invoice Sent", "Payment Partially"];
            const aInvoices = this._aCurrentFilteredData.filter(inv =>
                inv.CustomerName === sCustomerName && aPendingStatuses.includes(inv.Status)
            );

            aInvoices.forEach(inv => {
                const totalAmount = parseFloat(inv.TotalAmount || 0);
                const dueAmount = parseFloat(inv.DueAmount || inv.TotalAmount || 0);
                const creditTotal = parseFloat(inv.CreditNotesTotal || 0);
                const conversion = parseFloat(inv.ConversionRate || 1);

                const pending = (inv.Currency === "INR") ?
                    (inv.DueAmount) ? dueAmount - creditTotal : dueAmount :
                    dueAmount - creditTotal;

                var ResivedData = this.InvoicePaymentDetail.data.filter(payment => payment.InvNo === inv.InvNo);

                if (inv.Currency === "INR") {
                    inv.pendingAmountInINR = pending;
                    inv.ReceivedAmount = ResivedData.reduce((sum, pay) => sum + parseFloat(pay.ReceivedAmount || 0), 0);
                } else {
                    inv.pendingAmountInINR = pending * conversion;
                    inv.ReceivedAmount = (ResivedData.reduce((sum, pay) => sum + parseFloat(pay.ReceivedAmount || 0), 0) * conversion);
                }

                if (inv.ReceivedAmount < 0) inv.ReceivedAmount = 0;
            });

            //sort
            aInvoices.sort((a, b) => {
                const dA = new Date(a.InvoiceDate);
                const dB = new Date(b.InvoiceDate);
                return dB - dA; // latest first
            });

            if (!this.pPendingInvoicesDialog) {
                this.pPendingInvoicesDialog = Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.PendingInvoicesDialog",
                    controller: this
                });
            }

            this.pPendingInvoicesDialog.then(oDialog => {
                oDialog.setModel(new JSONModel({
                    customerName: sCustomerName,
                    count: aInvoices.length,
                    invoices: aInvoices,
                    AllTotalAmount: aInvoices.reduce((sum, inv) => {
                        let amount = 0;
                        if (inv.Currency === "INR") {
                            amount = parseFloat(inv.pendingAmountInINR || 0);
                        } else {
                            amount = parseFloat(inv.pendingAmountInINR || 0);
                        }
                        return sum + amount;
                    }, 0)
                }), "dialogData");

                this.getView().addDependent(oDialog);
                oDialog.open();
                this._clearChartSelection(oEvent);
            });
        },

        onCloseDialog: function (oEvent) {
            oEvent.getSource().getParent().getParent().close();
        },
        // onInvoiceNumberPress: function (oEvent) {
        //     this.getRouter().navTo("RouteManageInvoiceDetails", {
        //         sPath: encodeURIComponent(oEvent.getSource().getBindingContext("popoverData").getObject().InvNo),
        //         dash: "PaymentDashboard"
        //     });
        // },
        onInvoiceNumberPress: function (oEvent) {
            // Try to get context from multiple possible sources
            let oContext = oEvent.getSource().getBindingContext("popoverData");
            if (!oContext) {
                oContext = oEvent.getSource().getBindingContext("dialogData");
            }

            if (!oContext) {
                MessageToast.show(this.i18nModel.getText("noDataFound"));
                return;
            }

            const oRowData = oContext.getObject();
            if (!oRowData.InvNo) {
                MessageToast.show(this.i18nModel.getText("noInvoiceDetails"));
                return;
            }

            this.getRouter().navTo("RouteManageInvoiceDetails", {
                sPath: encodeURIComponent(oRowData.InvNo),
                dash: "PaymentDashboard"
            });
        },

       /*  onInvoiceCreditNotesPress: function (oEvent) {
            // Try to get context from multiple possible sources
            let oContext = oEvent.getSource().getBindingContext("popoverData");
            if (!oContext) {
                oContext = oEvent.getSource().getBindingContext("dialogData");
            }

            if (!oContext) {
                MessageToast.show(this.i18nModel.getText("noDataFound"));
                return;
            }

            const oRowData = oContext.getObject();
            if (!oRowData.CCInvNo) {
                MessageToast.show(this.i18nModel.getText("noCreditNoteDetails"));
                return;
            }

            this.getRouter().navTo("RouteCreditNoteDetails", {
                sPath: encodeURIComponent(oRowData.CCInvNo),
                dash: "PaymentDashboard"
            });
        }, */

        onPaymentBreakdownPress: function (oEvent) {
            this.getRouter().navTo("RouteManageInvoiceDetails", {
                sPath: encodeURIComponent(oEvent.getSource().getBindingContext("dialogData").getObject().InvNo),
                dash: "PaymentDashboard"
            });
        },

        onPendingInvoicePress: function (oEvent) {
            this.getRouter().navTo("RouteManageInvoiceDetails", {
                sPath: encodeURIComponent(oEvent.getSource().getBindingContext("dialogData").getObject().InvNo),
                dash: "PaymentDashboard"
            });
        },

        // --- CHART TYPE SWITCHERS ---
        _resetInvoiceCharts: function () {
            this.getView().getModel("invoiceChartTypeModel").setData({ ...INITIAL_CHART_TYPES });
            Object.entries(INVOICE_CHART_CONFIGS).forEach(([sChartKey, oConfig]) => {
                this._updateInvoiceChart(sChartKey, INITIAL_CHART_TYPES[oConfig.property]);
            });
        },

        // Rebuilds a chart's feeds for the requested type. Pie charts need
        // size/color feeds; column/bar/line charts need valueAxis/categoryAxis.
        _updateInvoiceChart: function (sChartKey, sType) {
            const oConfig = INVOICE_CHART_CONFIGS[sChartKey];
            if (!oConfig) {
                return;
            }
            const oChart = this.byId(oConfig.vizId);
            if (!oChart) {
                return;
            }
            const sVizType = (oConfig.typeMap && oConfig.typeMap[sType]) || sType;
            const bPie = sVizType === "pie";
            this.getView().getModel("invoiceChartTypeModel").setProperty("/" + oConfig.property, sVizType);
            // Adding a color/measure feed makes the viz engine restore the legend,
            // so keep it hidden after every initial load and type switch.
            oChart.setVizProperties({ legend: { visible: false } });
            oChart.destroyFeeds();
            if (bPie) {
                oChart.addFeed(new FeedItem({
                    uid: "size",
                    type: "Measure",
                    values: [oConfig.pieMeasure]
                }));
                oChart.addFeed(new FeedItem({
                    uid: "color",
                    type: "Dimension",
                    values: [oConfig.dimension]
                }));
            } else {
                oChart.addFeed(new FeedItem({
                    uid: "valueAxis",
                    type: "Measure",
                    values: oConfig.measures
                }));
                if (oConfig.secondaryMeasures) {
                    oChart.addFeed(new FeedItem({
                        uid: "valueAxis2",
                        type: "Measure",
                        values: oConfig.secondaryMeasures
                    }));
                }
                oChart.addFeed(new FeedItem({
                    uid: "categoryAxis",
                    type: "Dimension",
                    values: [oConfig.dimension]
                }));
            }
        },

        // Invoice Payment Status
        IN_onPressStatusColumn: function () { this._updateInvoiceChart("status", "column"); },
        IN_onPressStatusBar: function () { this._updateInvoiceChart("status", "bar"); },
        IN_onPressStatusLine: function () { this._updateInvoiceChart("status", "line"); },
        IN_onPressStatusPie: function () { this._updateInvoiceChart("status", "pie"); },

        // Monthly Invoice Trend
        IN_onPressMonthlyColumn: function () { this._updateInvoiceChart("monthly", "column"); },
        IN_onPressMonthlyBar: function () { this._updateInvoiceChart("monthly", "bar"); },
        IN_onPressMonthlyLine: function () { this._updateInvoiceChart("monthly", "line"); },
        IN_onPressMonthlyPie: function () { this._updateInvoiceChart("monthly", "pie"); },

        // Daily Number of Invoices
        IN_onPressCustomerColumn: function () { this._updateInvoiceChart("daily", "column"); },
        IN_onPressCustomerBar: function () { this._updateInvoiceChart("daily", "bar"); },
        IN_onPressCustomerLine: function () { this._updateInvoiceChart("daily", "line"); },
        IN_onPressCustomerPie: function () { this._updateInvoiceChart("daily", "pie"); },

        // Yearly Invoice Trend
        IN_onPressYearlyColumn: function () { this._updateInvoiceChart("yearly", "column"); },
        IN_onPressYearlyBar: function () { this._updateInvoiceChart("yearly", "bar"); },
        IN_onPressYearlyLine: function () { this._updateInvoiceChart("yearly", "line"); },
        IN_onPressYearlyPie: function () { this._updateInvoiceChart("yearly", "pie"); },

        onPressPaymentStackedColumn: function () { this.getView().getModel("invoiceChartTypeModel").setProperty("/paymentBreakdownType", "stacked_bar"); },
        onPressPaymentStackedBar: function () { this.getView().getModel("invoiceChartTypeModel").setProperty("/paymentBreakdownType", "column"); },
        onPressPaymentGroupedBar: function () { this.getView().getModel("invoiceChartTypeModel").setProperty("/paymentBreakdownType", "bar"); },
        onPressPendingColumn: function () { this.getView().getModel("invoiceChartTypeModel").setProperty("/pendingByCustomerType", "column"); },
        onPressPendingBar: function () { this.getView().getModel("invoiceChartTypeModel").setProperty("/pendingByCustomerType", "bar"); },

        onClearFilters: function () {
            this.byId("customerFilter").setSelectedKeys(null);
            this.byId("DashI_id_Date").setValue("");
            this.byId("branchFilter").setSelectedKeys([]); 

            // Suffix reset karein
            this.getView().getModel("headerModel").setProperty("/filterSuffix", "");
            const today = new Date();
            let year = today.getFullYear();
            let month = today.getMonth() + 1;

            // Determine financial year
            let financialYear;
            if (month < 4) {
                financialYear = (year - 1) + "-" + year;
            } else {
                financialYear = year + "-" + (year + 1);
            }

            this.byId("yearFilter").setValue(financialYear);
        },

        onPressback: function () {
            this.getRouter().navTo("RouteTilePage");
        },

        onLogout: function () {
            this.getRouter().navTo("RouteLoginPage");
        },

        onTotalInvoiceValueSelect: function (oEvent) {
            const oSelectedData = oEvent.getParameter("data")[0].data;
            if (!oSelectedData || !oSelectedData.Customer) return;

            const sCustomerName = oSelectedData.Customer;

            // Get all invoices of that customer from filtered data
            const aInvoices = this._aCurrentFilteredData.filter(inv => inv.CustomerName === sCustomerName);

            // Converted INR value for each invoice
            aInvoices.forEach(inv => {
                inv.totalAmountInINR = this._getInrValue(inv);
            });

            // Sort invoices by date (latest first)
            aInvoices.sort((a, b) => {
                const dA = new Date(a.InvoiceDate);
                const dB = new Date(b.InvoiceDate);
                return dB - dA;
            });

            // Calculate total value
            const totalValue = aInvoices.reduce((sum, inv) => sum + inv.totalAmountInINR, 0);
            var AllTotalAmount = aInvoices.reduce((sum, inv) => {
                let amount = 0;
                (inv.Currency === "INR") ?
                    amount = parseFloat(inv.TotalAmount || 0) :
                    amount = parseFloat(inv.AmountInINR || 0);
                return sum + amount;
            }, 0);

            oSelectedData['Total Value (INR)'] = AllTotalAmount;

            // Lazy-load the fragment if not already loaded
            if (!this.pTotalInvoicesDialog) {
                this.pTotalInvoicesDialog = Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.TotalInVoiceValue",
                    controller: this
                });
            }

            this.pTotalInvoicesDialog.then(oDialog => {
                // Compose dynamic title — localized prefix + customer name
                const sTitlePrefix = this.i18nModel.getText("totalInvoiceValue");
                const sTitle = `${sTitlePrefix} - ${sCustomerName} (${aInvoices.length})`;

                // Set model with data for dialog
                oDialog.setModel(new JSONModel({
                    customerName: sCustomerName,
                    count: aInvoices.length,
                    invoices: aInvoices,
                    totalValue: totalValue,
                    AllTotalAmount: AllTotalAmount
                }), "dialogData");

                // Set dynamic title here
                oDialog.setTitle(sTitle);

                this.getView().addDependent(oDialog);
                oDialog.open();
                this._clearChartSelection(oEvent);
            });
        },

        onMonthlyInvoiceSelect: function (oEvent) {
            var aData = oEvent.getParameter("data");
            if (!aData || !aData[0] || !aData[0].data) return;

            const oSelectedData = aData[0].data;
            const sMonthLabel = oSelectedData.Month;  // e.g. "Apr-2024"
            if (!sMonthLabel) return;

            const monthNamesShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

            // Extract month and year
            const [sMonth, sYear] = sMonthLabel.split("-");
            const monthIndex = monthNamesShort.indexOf(sMonth); // JS month index (0–11)
            const iYear = parseInt(sYear, 10);

            if (monthIndex === -1 || isNaN(iYear)) {
                MessageToast.show(this.i18nModel.getText("noDataForSelectedMonth"));
                return;
            }

            // Filter invoices by month + year
            const aInvoices = (this._aCurrentFilteredData || []).filter(inv => {
                if (!inv || !inv.InvoiceDate) return false;
                const invDate = new Date(inv.InvoiceDate);
                return !isNaN(invDate.getTime()) &&
                    invDate.getMonth() === monthIndex &&
                    invDate.getFullYear() === iYear;
            });
            aInvoices.sort((a, b) => new Date(a.InvoiceDate) - new Date(b.InvoiceDate));

            // Convert each invoice to INR
            aInvoices.forEach(inv => {
                const rawValue = this._getInrValue(inv);
                const numValue = Number(String(rawValue).replace(/[^0-9.-]+/g, ""));
                inv.totalAmountInINR = isNaN(numValue) ? 0 : numValue;
                inv.gstAmountInINR = this._convertToInr(inv.CGST, inv)
                + this._convertToInr(inv.SGST, inv)
                + this._convertToInr(inv.IGST, inv);
            });

            // Total value in INR
            const totalValue = aInvoices.reduce((sum, inv) => sum + (inv.totalAmountInINR || 0), 0);
            

            // Total considering currency
            const AllTotalAmount = aInvoices.reduce((sum, inv) => {
                const amount = (inv.Currency === "INR") ?
                    parseFloat(inv.TotalAmount || 0) :
                    parseFloat(inv.AmountInINR || 0);
                return sum + (isNaN(amount) ? 0 : amount);
            }, 0);

            const gstAmountInINR = aInvoices.reduce(
                (sum, inv) => sum + inv.gstAmountInINR,
                0
            );

            // Update selected data with total
            aData[0].data["Total Value (INR)"] = AllTotalAmount;

            // Lazy load fragment
            if (!this.pMonthlyInvoicesDialog) {
                this.pMonthlyInvoicesDialog = Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.MonthlyInvoice",
                    controller: this
                });
            }

            this.pMonthlyInvoicesDialog.then(oDialog => {
                const sTitle = `${this.i18nModel.getText("monthlyinvoicefor")} ${sMonth}-${iYear} (${aInvoices.length})`;

                // Only three statuses are shown, in this fixed order.
                aInvoices.forEach(inv => {
                    inv.Status = this._normalizeInvoiceStatus(inv.Status);
                    inv.statusRank = this._getInvoiceStatusRank(inv.Status);
                });

                oDialog.setModel(new JSONModel({
                    month: `${sMonth}-${iYear}`,
                    count: aInvoices.length,
                    invoices: aInvoices,
                    totalValue: totalValue,
                    AllTotalAmount: AllTotalAmount,
                    gstAmountInINR: gstAmountInINR
                }), "dialogData");

                oDialog.setTitle(sTitle);
                this.getView().addDependent(oDialog);
                oDialog.open();
                this._clearChartSelection(oEvent);
            });
        },

        onDailyInvoiceSelect: async function (oEvent) {
            const sDay = oEvent.getParameter("data")?.[0]?.data?.Day;
            if (!sDay) return;

            const aDays = this.getView().getModel("chartData")
                .getProperty("/dailyInvoiceCounts") || [];
            const oDay = aDays.find(day => day.dayLabel === sDay);
            if (!oDay) return;

            if (!this.pDailyInvoicesDialog) {
                const oView = this.getView();

                this.pDailyInvoicesDialog = Fragment.load({
                    id: oView.getId(),
                    name: "sap.ui.com.project1.fragment.DailyInvoice",
                    controller: this
                }).then(oDialog => {
                    oView.addDependent(oDialog);
                    return oDialog;
                }).catch(error => {
                    this.pDailyInvoicesDialog = null;
                    throw error;
                });
            }

            try {
                const oDialog = await this.pDailyInvoicesDialog;

                // Only three statuses are shown, in this fixed order.
                const aDailyInvoices = (oDay.invoices || []).map(inv => {
                    const sNormalized = this._normalizeInvoiceStatus(inv.Status);
                    return Object.assign({}, inv, {
                        Status: sNormalized,
                        statusRank: this._getInvoiceStatusRank(sNormalized)
                    });
                });

                oDialog.setModel(new JSONModel({
                    title: `Invoices for ${sDay}`,
                    count: aDailyInvoices.length,
                    invoices: aDailyInvoices,
                    AllTotalAmount: oDay.totalAmountInINR
                }), "dialogData");

                oDialog.open();
                this._clearChartSelection(oEvent);
            } catch (error) {
                MessageToast.show(this.i18nModel.getText("commonErrorMessage"));
            }
        },

        onCloseDailyInvoiceDialog: function (oEvent) {
            oEvent.getSource().getParent().getParent().close();
        },

        onDailyInvoiceNumberPress: function (oEvent) {
            this.onInvoiceNumberPress(oEvent);
        },

       /*  onMonthlyInvoiceSelectCreditNote: function (oEvent) {
            const aData = oEvent.getParameter("data");
            if (!aData || !aData[0] || !aData[0].data) return;

            const oSelectedData = aData[0].data;
            const sMonthLabel = oSelectedData.Month;  // e.g. "Apr-2024"
            if (!sMonthLabel) return;

            const monthNamesShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

            // --- extract month and year from label like "Apr-2024"
            const [sMonth, sYear] = sMonthLabel.split("-");
            const monthIndex = monthNamesShort.indexOf(sMonth); // JS month index (0–11)
            const iYear = parseInt(sYear, 10);

            if (monthIndex === -1 || isNaN(iYear)) {
                MessageToast.show(this.i18nModel.getText("noDataForSelectedMonth"));
                return;
            }

            // filter invoices by month + year
            const aInvoices = (this._aCurrentFilteredDataCreditNote || []).filter(inv => {
                if (!inv || !inv.InvoiceDate) return false;
                const invDate = new Date(inv.InvoiceDate);
                if (isNaN(invDate.getTime())) return false;
                return invDate.getMonth() === monthIndex && invDate.getFullYear() === iYear;
            });

            // convert to INR properly
            aInvoices.forEach(inv => {
                const raw = this._getInrValue(inv);
                const num = Number(String(raw).replace(/[^0-9.-]+/g, ""));
                inv.totalAmountInINR = isNaN(num) ? 0 : num;
            });

            const totalValue = aInvoices.reduce((sum, inv) => sum + (inv.totalAmountInINR || 0), 0);

            // lazy load fragment
            if (!this.pMonthlyInvoicesDialogCreditNote) {
                this.pMonthlyInvoicesDialogCreditNote = Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.MonthlyInvoiceCreditNote",
                    controller: this
                });
            }

            this.pMonthlyInvoicesDialogCreditNote.then(oDialog => {
                // Compose dynamic dialog title using i18n text plus selected month-year
                const sTitle = this.i18nModel.getText("monthlycreditnotefor") + " " + sMonth + "-" + iYear;

                oDialog.setModel(new JSONModel({
                    month: `${sMonth}-${iYear}`, // pass month + year
                    invoices: aInvoices,
                    totalValue: totalValue,
                    AllTotalAmount: aInvoices.reduce((sum, inv) => {
                        let amount = 0;
                        if (inv.Currency === "INR") {
                            amount = parseFloat(inv.TotalAmount || 0);
                        } else {
                            amount = parseFloat(inv.AmountInINR || 0);
                        }
                        return sum + amount;
                    }, 0)
                }), "dialogData");

                oDialog.setTitle(sTitle);  // Set dynamic title here

                this.getView().addDependent(oDialog);
                oDialog.open();
            });
        }, */

        onYearlyInvoiceSelect: function (oEvent) {
            const aData = oEvent.getParameter("data");
            if (!aData || !aData[0] || !aData[0].data) return;

            const oSelectedData = aData[0].data;
            const sYearRaw = oSelectedData.Year || oSelectedData.year;
            const iYear = parseInt(String(sYearRaw), 10);

            if (isNaN(iYear)) {
                MessageToast.show(this.i18nModel.getText("noDataForSelectedYear"));
                return;
            }

            // Determine FY from clicked year
            const fyStartYear = iYear;
            const fyEndYear = fyStartYear + 1;
            const fyLabel = `${fyStartYear}-${fyEndYear}`;

            // const aAllInvoices = this._aAllInvoices || this._aCurrentFilteredData || this.rawInvoiceData || [];
            const aAllInvoices = this._aYearlyTrendData || [];

            // Filter invoices inside Apr 1 (fyStartYear) – Mar 31 (fyEndYear)
            const aInvoices = aAllInvoices.filter(inv => {
                if (!inv || !inv.InvoiceDate) return false;
                const dInv = new Date(inv.InvoiceDate);
                if (isNaN(dInv.getTime())) return false;

                const fyStartDate = new Date(fyStartYear, 3, 1);  // Apr 1 of selected year
                const fyEndDate = new Date(fyEndYear, 2, 31, 23, 59, 59); // Mar 31 of next year with time

                return dInv >= fyStartDate && dInv <= fyEndDate;
            });

            // Attach numeric INR value
            aInvoices.forEach(inv => {
                const raw = this._getInrValue(inv);
                const num = Number(String(raw).replace(/[^0-9.-]+/g, ""));
                inv.totalAmountInINR = isNaN(num) ? 0 : num;
            });

            // Sort latest first
            aInvoices.sort((a, b) => new Date(a.InvoiceDate) - new Date(b.InvoiceDate));

            // Compute FY total
            const totalValue = aInvoices.reduce((sum, inv) => sum + (inv.totalAmountInINR || 0), 0);
            var AllTotalAmount = aInvoices.reduce((sum, inv) => {
                let amount = 0;
                (inv.Currency === "INR") ?
                    amount = parseFloat(inv.TotalAmount || 0) :
                    amount = parseFloat(inv.AmountInINR || 0);
                return sum + amount;
            }, 0);

            // Lazy load dialog
            aData[0].data['Total Value (INR)'] = AllTotalAmount;

            if (!this.pYearlyInvoicesDialog) {
                this.pYearlyInvoicesDialog = Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.YearlyInvoice",
                    controller: this
                });
            }

            this.pYearlyInvoicesDialog.then(oDialog => {
                oDialog.setModel(new JSONModel({
                    year: fyLabel,
                    count: aInvoices.length,
                    invoices: aInvoices,
                    totalValue: totalValue,
                    AllTotalAmount: AllTotalAmount
                }), "dialogData");

                this.getView().addDependent(oDialog);
                oDialog.open();
                this._clearChartSelection(oEvent);
            });
        }

    });
});
