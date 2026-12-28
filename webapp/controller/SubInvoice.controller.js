sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/BusyIndicator",
    "sap/ui/core/Fragment",
    "../utils/validation",
    "../model/formatter",
    "sap/ui/export/Spreadsheet"

], function (BaseController, JSONModel, MessageToast, MessageBox, BusyIndicator, Fragment, utils,Formatter,Spreadsheet) {
    "use strict";

    return BaseController.extend("sap.ui.com.project1.controller.SubInvoice", {

		onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteSubscriptionInvoice").attachMatched(this._onRouteMatched, this);
        },
        getGroupHeader: function (oGroup) {
            return this.getStyledGroupHeader(oGroup);
        },
        _onRouteMatched: async function () {

    await this.commonLoginFunction("");

    const SERange = this.byId("PO_id_InvoiceDate");

    // Calculate current financial year
    const oToday = new Date();
    let iYear = oToday.getFullYear();

    if (oToday.getMonth() < 3) {
        iYear--;
    }

    const StartDate = new Date(iYear, 3, 1);
    const EndDate = new Date(iYear + 1, 2, 31);

    // Set default date range
    SERange.setDateValue(StartDate);
    SERange.setSecondDateValue(EndDate);

    const oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
        pattern: "yyyy-MM-dd"
    });

    var filters = {
        StartDate: oDateFormat.format(StartDate),
        EndDate: oDateFormat.format(EndDate)
    };

    if(this.getView().getModel("LoginModel").getData().Role!=="SuperAdmin"){
       filters.UserID=this.getView().getModel("LoginModel").getData().UserID
    }

    this.getBusyDialog();

    try {
        const oPaymentdata = await this.ajaxReadWithJQuery(
            "SubscriptionInvoice",
            filters
        );

        const oPaymentModel = new JSONModel(oPaymentdata.data);
        this.getView().setModel(oPaymentModel, "PaymentModel");

    } catch (error) {
        console.error(error);
    } finally {
        this.closeBusyDialog();
    }
},
PO_onPressClear: function () {

    this.getView().byId("PO_id_Invoice").setSelectedKey("");

    this.getView().byId("PO_id_Status").setSelectedKey("");

    const oDateRange = this.getView().byId("PO_id_InvoiceDate");

    oDateRange.setDateValue(null);
    oDateRange.setSecondDateValue(null);


},
  Cust_read: async function () {

    const InvoiceNo = this.byId("PO_id_Invoice").getSelectedKey();
    const Status = this.byId("PO_id_Status").getSelectedKey();

    const SERange = this.byId("PO_id_InvoiceDate");

    const StartDate = SERange.getDateValue();
    const EndDate = SERange.getSecondDateValue();

    const oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
        pattern: "yyyy-MM-dd"
    });

    const filters = {};

    if (InvoiceNo) {
        filters.InvoiceNo = InvoiceNo;
    }

    if (Status) {
        filters.Status = Status;
    }
    if(this.getView().getModel("LoginModel").getData().Role!=="SuperAdmin"){
        filters.UserID=this.getView().getModel("LoginModel").getData().UserID
    }
    if (StartDate && EndDate) {
        filters.StartDate = oDateFormat.format(StartDate);
        filters.EndDate = oDateFormat.format(EndDate);
    }

    this.getBusyDialog();

    try {
        const oPaymentdata = await this.ajaxReadWithJQuery(
            "SubscriptionInvoice",
            filters
        );

        const oPaymentModel = new JSONModel(oPaymentdata.data);
        this.getView().setModel(oPaymentModel, "PaymentModel");

    } catch (error) {
        console.error(error);
    } finally {
        this.closeBusyDialog();
    }
},
       AD_onPressEditSubDetails: function (oEvent) {

    var oSelectedData = oEvent.getSource()
        .getBindingContext("PaymentModel")
        .getObject();

    // Set selected row data in Component Model
    this.getOwnerComponent().setModel(
        new sap.ui.model.json.JSONModel(oSelectedData),
        "SelectedSubscriptionModel"
    );

    var oRouter = this.getOwnerComponent().getRouter();

    oRouter.navTo("RouteSubscriptionInvoiceDetails", {
         sPath: encodeURIComponent(oSelectedData.InvoiceNo),
         UserID:oSelectedData.UserID,
         from:"Invoice"
    });
},
           onNavBack: function () {
            var oComponent = this.getOwnerComponent();
            var oReturnModel = oComponent.getModel("SubscriptionInvoiceReturnModel");
            var oReturnTarget = oReturnModel && oReturnModel.getData();

            if (oReturnTarget) {
                oComponent.getRouter().navTo("RouteSubscription", {
                    sPath: oReturnTarget.sPath,
                    from: oReturnTarget.from
                });
                oComponent.setModel(null, "SubscriptionInvoiceReturnModel");
                return;
            }

            oComponent.getRouter().navTo("TilePage");
        },

        onHome: function () {
            this.CommonLogoutFunction();
        },
MD_onDownload: function () {

    const oModel = this.getView().getModel("PaymentModel");
    const aData = oModel.getData() || [];

    if (!aData.length) {
        sap.m.MessageToast.show("No invoice data available to download.");
        return;
    }

    const aColumns = [

           {
            label: "Subscription ID",
            property: "SubscriptionID",
            type: "string"
        },
        {
            label: "Invoice No",
            property: "InvoiceNo",
            type: "string"
        },
        {
            label: "Invoice Date",
            property: "InvoiceDate",
            type: "string"
        },
        {
            label: "Total Amount",
            property: "GrandTotal",
            type: "number",
            scale: 2
        },
        {
            label: "GST Amount",
            property: "GSTAmount",
            type: "number",
            scale: 2
        },
        {
            label: "Status",
            property: "Status",
            type: "string"
        }
    ];

    const aExcelData = aData.map(oItem => {

        const nIGST = Number(oItem.IGST) || 0;
        const nCGST = Number(oItem.CGST) || 0;
        const nSGST = Number(oItem.SGST) || 0;

        return {
            SubscriptionID:oItem.SubscriptionID,
            InvoiceNo: oItem.InvoiceNo || "",
            InvoiceDate: this.Formatter.formatDate(oItem.InvoiceDate),
            GrandTotal: Number(oItem.GrandTotal) || 0,
            GSTAmount: nIGST > 0
                ? nIGST
                : nCGST + nSGST,
            Status: oItem.Status || ""
        };

    });

    const oSettings = {
        workbook: {
            columns: aColumns,
            context: {
                sheetName: "Invoice List"
            }
        },
        dataSource: aExcelData,
        fileName: "StayVriksha_Invoice_List.xlsx"
    };

    const oSpreadsheet = new sap.ui.export.Spreadsheet(oSettings);

    oSpreadsheet.build()
        .then(function () {
            sap.m.MessageToast.show("Excel downloaded successfully.");
        })
        .catch(function (oError) {
            console.error("Excel download error:", oError);
            sap.m.MessageBox.error("Unable to download Excel file.");
        })
        .finally(function () {
            oSpreadsheet.destroy();
        });

}

	});
});
