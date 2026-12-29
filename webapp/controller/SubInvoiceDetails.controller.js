
sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/BusyIndicator",
    "sap/ui/core/Fragment",
    "../utils/validation",
    "../model/formatter"
], function (
    BaseController,
    JSONModel,
    MessageToast,
    MessageBox,
    BusyIndicator,
    Fragment,
    utils,
    formatter
) {
    "use strict";

    return BaseController.extend(
        "sap.ui.com.project1.controller.SubInvoiceDetails",
        {

            // =====================================================
            // INITIALIZATION
            // =====================================================

            onInit: function () {
                this.getOwnerComponent()
                    .getRouter()
                    .getRoute("RouteSubscriptionInvoiceDetails")
                    .attachMatched(this._onRouteMatched, this);
            },

            _onRouteMatched: async function (oEvent) {
               await this.commonLoginFunction("");
               this.flag=true
                this.i18nModel = this.getView().getModel("i18n").getResourceBundle();

               this.getView().setModel(
    new JSONModel({
        Form: true,
        Table: false
    }),
    "visiablityPlay"
);
   this.getView().setModel(
    new JSONModel({}),"PaymentModel"
);

                const oArguments = oEvent.getParameter("arguments") || {};

                this.nUserID=oArguments.UserID
                this.from=oArguments.from


                const sInvoiceNo = decodeURIComponent(
                    oArguments.sPath || ""
                );

                this._sInvoiceNo = sInvoiceNo;

                this._aDeletedItemIDs = [];
                this._aOriginalItems = null;
                this._oOriginalTotals = null;

                const oView = this.getView();

                oView.setModel(new JSONModel({
                    IsEditing: false,
                    IsSaving: false
                }), "InvoiceUIModel");

                this.getBusyDialog();

                try {

                    const oLoginModel = oView.getModel("LoginModel");

                    var sUserID = oLoginModel &&
                        oLoginModel.getProperty("/UserID");

                    if (!sUserID) {
                        throw new Error("User ID not found.");
                    }
                    if(this.getView().getModel("LoginModel").getData().Role==="SuperAdmin"){
                          sUserID=this.nUserID
                    }

                    const [
                        oLoginResponse,
                        oInvoiceResponse
                    ] = await Promise.all([

                        this.ajaxReadWithJQuery(
                            "HM_Login",
                            { UserID: sUserID }
                        ),

                        this.ajaxReadWithJQuery(
                            "SubscriptionInvoiceDetails",
                            { InvoiceNo: sInvoiceNo }
                        )

                    ]);

                    const oLoginData =
                        oLoginResponse && oLoginResponse.data;

                    const oInvoiceData =
                        oInvoiceResponse && oInvoiceResponse.data;

                    if (!oLoginData) {
                        throw new Error("Customer details not found.");
                    }

                    if (
                        !oInvoiceData ||
                        !Array.isArray(oInvoiceData.InvoiceHeader) ||
                        !oInvoiceData.InvoiceHeader.length
                    ) {
                        throw new Error("Invoice header not found.");
                    }

                    const oHeader = oInvoiceData.InvoiceHeader[0];

                    oLoginData.InvoiceDate =
                        formatter.DateFormat(new Date());

                          oLoginData.Status =
                        oHeader.Status;

                    oView.setModel(
                        new JSONModel(oLoginData),
                        "SelectedCustomerModel"
                    );

                    const aRawItems = Array.isArray(
                        oInvoiceData.InvoiceItems
                    )
                        ? oInvoiceData.InvoiceItems
                        : oInvoiceData.InvoiceItems
                            ? [oInvoiceData.InvoiceItems]
                            : [];


                    const aItems = aRawItems.map(
                        (oItem, iIndex) => {

                            const sStartDate =
                                this._formatInvoiceDate(oItem.StartDate);

                            const sEndDate =
                                this._formatInvoiceDate(oItem.EndDate);

                            const iDays =
                                this._calculateInclusiveDays(
                                    sStartDate,
                                    sEndDate
                                );

                            const oMappedItem = {
                                ...oItem,

                                ItemID:
                                    oItem.ItemID ||
                                    oItem.ID ||
                                    null,

                                IndexNo:
                                    Number(oItem.IndexNo) ||
                                    iIndex + 1,

                                Particulars:
                                    oItem.Particulars ||
                                    oItem.PackageName ||
                                    "",

                                SAC:
                                    oItem.SAC ||
                                    oItem.SACCode ||
                                    "996322",

                                GSTApplicable:
                                    String(
                                        oItem.GSTApplicable ??
                                        oItem.TaxableAmount ??
                                        "YES"
                                    ).toUpperCase(),

                                Unit:
                                    oItem.Unit,
                                StartDate: sStartDate,
                                EndDate: sEndDate,

                                GrossPrice:
                                    Number(
                                        oItem.GrossPrice ??
                                        oItem.BasicPrice ??
                                        0
                                    ),

                                Discount:
                                    Number(
                                        oItem.Discount ??
                                        oItem.DiscountAmount ??
                                        0
                                    ),

                                Total: Number(
                                    oItem.Total ??
                                    oItem.TotalAmount ??
                                    0
                                )
                            };

                            oMappedItem.Duration = iDays
                                ? iDays + (
                                    iDays === 1
                                        ? " Day"
                                        : " Days"
                                )
                                : "";

                            return oMappedItem;
                        }
                    );
              

oView.setModel(
    new JSONModel(aItems),
    "SubDataModel"
);

                    const fCGST = Number(oHeader.CGST) || 0;
                    const fSGST = Number(oHeader.SGST) || 0;
                    const fIGST = Number(oHeader.IGST) || 0;

                    const oTotals = {

                        InvoiceNo:
                            oHeader.InvoiceNo || sInvoiceNo,

                         SubscriptionID:   oHeader.SubscriptionID,

                         Status:oHeader.Status,

                        InvoiceDate:
                            this._formatInvoiceDate(
                                oHeader.InvoiceDate
                            ),

                        SubTotal:
                            Number(oHeader.SubTotal) || 0,

                        GSTPercentage:
                            Number(oHeader.GSTPercentage) || 0,

                        GSTType:
                            oHeader.GSTType || ((fCGST > 0 || fSGST > 0)
                                ? "CGST/SGST"
                                : "IGST"),

                        CGST: fCGST,
                        SGST: fSGST,
                        IGST: fIGST,

                        // Previous invoice/advance amount already adjusted against this invoice
                        AmountPaid: Number(oHeader.PreviousAmount) || 0,

                        // Cumulative payments received against this invoice
                        RecievedAmount: Number(oHeader.RecievedAmount ?? oHeader.ReceivedAmount) || 0,

                        GrandTotal: Number(oHeader.GrandTotal) || 0,

                        DueAmount: Math.max(
                            0,
                            Number(oHeader.GrandTotal || 0) -
                            Number(oHeader.PreviousAmount || 0) -
                            Number(oHeader.RecievedAmount ?? oHeader.ReceivedAmount ?? 0)
                        ),
                        SubscriptionID:oHeader.SubscriptionID,
                        RefundProcessed:oHeader.RefundProcessed

                    };

                    oView.setModel(
                        new JSONModel(oTotals),
                        "InvoiceTotalModel"
                    );

                 const oPackageItem = aItems.find(function (oItem) {
    return oItem.Particulars &&
        oItem.Particulars.includes("StayVriksha Package");
});

if (oPackageItem) {

    const oStartDate = this._parseInvoiceDate(oPackageItem.StartDate);
    const oEndDate = this._parseInvoiceDate(oPackageItem.EndDate);
      this.StartDate=oPackageItem.StartDate
      this.EndDate=oPackageItem.EndDate
      this.Particulars = oPackageItem.Particulars.replace(" - StayVriksha Package", "");


    this.getView().getModel("InvoiceTotalModel")
        .setProperty("/MinStartDate", oStartDate);
          this.getView().getModel("InvoiceTotalModel")
        .setProperty("/MaxEndDate", oEndDate);
      this.getView().getModel("InvoiceTotalModel")
        .setProperty("/InvoiceStartDate", this._formatInvoiceDate(oPackageItem.StartDate));
      this.getView().getModel("InvoiceTotalModel")
        .setProperty("/InvoiceEndDate", this._formatInvoiceDate(oPackageItem.EndDate));
}

                    this._oInvoiceHeader = {
                        ...oHeader
                    };
                    
                        let filter = { companyCode: "KT001" };

             const oCompanyDetailsModel = await this.ajaxReadWithJQuery("CompanyCodeDetails", filter);
             this.getView().setModel(new JSONModel(oCompanyDetailsModel?.data || []), "CompanyDetailsModel");
                    this._recalculateInvoiceTotals();

                } catch (oError) {

                    console.error(
                        "Invoice loading failed:",
                        oError
                    );

                    MessageBox.error(
                        oError.message ||
                        "Unable to load invoice details."
                    );

                } finally {

                    this.closeBusyDialog();

                }
            },
             onReceivedDateDatePickerChange: function (oEvent) {
                utils._LCvalidateDate(oEvent);
            },
   onChangeReceivedAmount: function (oEvent) {

    var oInput = oEvent.getSource();

    var oPaymentModel = this.getView().getModel("PaymentModel");
    var oPaymentData = oPaymentModel.getData();

    var fReceivedAmount = Number(oPaymentData.ReceivedAmount) || 0;

    // Keep original due amount
    var fOriginalDueAmount = Number(oPaymentData.OriginalDueAmount);

    if (isNaN(fOriginalDueAmount)) {
        fOriginalDueAmount = Number(oPaymentData.DueAmount) || 0;

        oPaymentModel.setProperty(
            "/OriginalDueAmount",
            fOriginalDueAmount
        );
    }

    if (fReceivedAmount > fOriginalDueAmount) {

        oInput.setValueState(sap.ui.core.ValueState.Error);
        oInput.setValueStateText(
            "Received amount cannot be greater than Due Amount."
        );

        oPaymentModel.setProperty("/DueAmount", fOriginalDueAmount);
        this.ResivedAmount = false;

    } else {

        oInput.setValueState(sap.ui.core.ValueState.None);
        oInput.setValueStateText("");

        var fRemainingDue = fOriginalDueAmount - fReceivedAmount;

        oPaymentModel.setProperty(
            "/DueAmount",
            Math.max(0, fRemainingDue)
        );

        this.ResivedAmount = true;
    }
},
        

onChangePaymentRecived: async function () {
       var paymentModel = this.getView().getModel("PaymentModel").getData();
                const isTransactionValid = paymentModel.PaymentType === "UPI"
                    ? utils._LCvalidateMandatoryField(sap.ui.getCore().byId("MI_id_TransactionID"), "ID")
                    : true;

                const isMandatoryValid =
                    utils._LCstrictValidationComboBox(sap.ui.getCore().byId("idInvoicePaymentMode"), "ID") &&
                    isTransactionValid &&
                    utils._LCvalidateDate(sap.ui.getCore().byId("idReceivedDate"), "ID");

                let isCurrencyValid = true;
                if (paymentModel.Currency !== "INR") {
                    isCurrencyValid = utils._LCvalidateAmount(sap.ui.getCore().byId("idFrgConvertionRate"), "ID");
                }

                var receivedAmount = parseFloat((paymentModel.ReceivedAmount || "0").replaceAll(',', ''));
                var isReceivedAmountInvalid = isNaN(receivedAmount) || receivedAmount <= 0;

                if (!isMandatoryValid || !isCurrencyValid) {
                    MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                    return;
                }

                if (isReceivedAmountInvalid) {
                    sap.ui.getCore().byId("idReceivedAmount")
                        .setValueState("Error")
                        .setValueStateText(this.i18nModel.getText("invoiceRecievedAmountMessage"));
                    MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                    return;
                }

                const isValid = isMandatoryValid && isCurrencyValid;
                if (!this.ResivedAmount) {
                    MessageToast.show(this.i18nModel.getText(this.i18nModel.getText("exceedthedueamount")));
                    return;
                }
                if (!isValid) {
                    MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                    return;
                }
                if (Number(paymentModel.DueAmount) < 0) {
                    MessageToast.show(this.i18nModel.getText("dueAmountZeroOrNegative"));
                    return;
                }

    const oView = this.getView();

    const oPaymentModel = oView.getModel("PaymentModel");
    const oTotalsModel = oView.getModel("InvoiceTotalModel");
    const oUIModel = oView.getModel("InvoiceUIModel");
    const oItemsModel = oView.getModel("SubDataModel");

    const oPayment = oPaymentModel.getData() || {};
    const oTotals = oTotalsModel.getData() || {};
    const aItems = oItemsModel.getData() || [];

    const fPayment = Number(oPayment.ReceivedAmount);
    const fDue = Number(oTotals.DueAmount) || 0;
    const fGrandTotal = Number(oTotals.GrandTotal) || 0;
    const fAlreadyReceived = Number(oTotals.RecievedAmount) || 0;

    // -----------------------------------------
    // 1. VALIDATION
    // -----------------------------------------

    if (!Number.isFinite(fPayment) || fPayment <= 0) {
        MessageBox.warning("Enter a valid received amount greater than zero.");
        return;
    }

    if (fPayment > fDue) {
        MessageBox.warning("Received amount cannot be greater than the due amount.");
        return;
    }

    if (!oPayment.PaymentType) {
        MessageBox.warning("Please select a payment method.");
        return;
    }

    if (!aItems.length) {
        MessageBox.warning("Please add at least one invoice item.");
        return;
    }

    const fNewReceived = Number(
        (fAlreadyReceived + fPayment).toFixed(2)
    );

    const fNewDue = Number(
        (fGrandTotal - fNewReceived).toFixed(2)
    );

    const sStatus = fNewDue <= 0
        ? "Payment Received"
        : "Payment Partially";

    try {

        this.getBusyDialog()

        // -----------------------------------------
        // 2. SAVE INVOICE HEADER AND ITEMS
        // -----------------------------------------

        const oInvoicePayload = {

            InvoiceNo: this._sInvoiceNo,

            InvoiceHeader: {
                SubscriptionID: oTotals.SubscriptionID,
                SubTotal: Number(oTotals.SubTotal) || 0,
                CGST: Number(oTotals.CGST) || 0,
                SGST: Number(oTotals.SGST) || 0,
                IGST: Number(oTotals.IGST) || 0,
                GrandTotal: fGrandTotal,
                RecievedAmount: fAlreadyReceived,
                Status: sStatus
            },

        InvoiceItems: aItems.map(oItem => {

    const oData = { ...oItem };

    oData.StartDate = oData.StartDate
        ? oData.StartDate.split("/").reverse().join("-")
        : "";

    oData.EndDate = oData.EndDate
        ? oData.EndDate.split("/").reverse().join("-")
        : "";

    delete oData.IndexNo;
    delete oData.UnitText;

    oData.InvoiceNo = this._sInvoiceNo;

    return oData;

})

        };

        const oInvoiceResponse = await this.ajaxUpdateWithJQuery(
            "SubscriptionInvoiceDetails",
            {
                data: oInvoicePayload
            }
        );

        if (!oInvoiceResponse || oInvoiceResponse.success === false) {
            throw new Error(
                oInvoiceResponse?.message || "Failed to save invoice details."
            );
        }

        // -----------------------------------------
        // 3. RECORD PAYMENT
        // -----------------------------------------

        const oPaymentPayload = {
            data: {
                SubscriptionID: oTotals.SubscriptionID,
                TransactionID: oPayment.TransactionId ? oPayment.TransactionId : oPayment.ReceivedBy,
                Amount: fPayment,
                PaymentMethod: oPayment.PaymentType,
                PaymentGateway: "Manual",
                PaymentStatus: "Success",
                PaymentDate: new Date().toISOString().split("T")[0],

                InvNo: this._sInvoiceNo,
                RecievedAmount: fNewReceived,

                CGST: Number(oTotals.CGST) || 0,
                SGST: Number(oTotals.SGST) || 0,
                IGST: Number(oTotals.IGST) || 0,

                SubTotal: Number(oTotals.SubTotal) || 0,
                TotalAmount:fGrandTotal,
                GrandTotal: fGrandTotal,

                Status: sStatus
            }
        };

        const oPaymentResponse = await this.ajaxCreateWithJQuery(
            "SubscriptionInvoicePayment",
            oPaymentPayload
        );

        if (!oPaymentResponse || oPaymentResponse.success === false) {
            throw new Error(
                oPaymentResponse?.message || "Payment recording failed."
            );
        }

        // -----------------------------------------
        // 4. UPDATE TOTALS MODEL
        // -----------------------------------------

        oTotalsModel.setProperty("/RecievedAmount", fNewReceived);
        oTotalsModel.setProperty("/DueAmount", fNewDue);
        oTotalsModel.setProperty("/Status", sStatus);


        // -----------------------------------------
        // 5. UPDATE INVOICE HEADER
        // -----------------------------------------

        this._oInvoiceHeader = {
            ...(this._oInvoiceHeader || {}),
            RecievedAmount: fNewReceived,
            Status: sStatus
        };

        // -----------------------------------------
        // 6. LOCK EDITING
        // -----------------------------------------

        oUIModel.setProperty("/IsEditing", false);

        this._aOriginalItems = null;
        this._oOriginalTotals = null;
        this._aDeletedItemIDs = [];

        // -----------------------------------------
        // 7. CLOSE PAYMENT DIALOG
        // -----------------------------------------

        if (this.HM_Dialog) {
            this.HM_Dialog.close();
        }

        oPaymentModel.setProperty("/ReceivedAmount", "");
        oPaymentModel.setProperty("/TransactionId", "");

      MessageBox.success(
    "Invoice details saved and payment recorded successfully.",
    {
        styleClass: "myUnifiedBtn"
    }
    
);
      await this._onRouteMatched({

            getParameter: function (sName) {

                if (sName === "arguments") {
                    return {
                        sPath: encodeURIComponent(this._sInvoiceNo),
                        UserID:this.nUserID,
                        from:"Invoice"
                    };
                }

                return null;

            }.bind(this)

        });

    } catch (oError) {

        console.error("Invoice payment error:", oError);

        MessageBox.error(
            oError.message || "Failed to save invoice or record payment."
        );

    } finally {

        this.closeBusyDialog()

    }

},

_resetInvoiceValueStates: function (oControl) {

    if (
        oControl.isA("sap.m.Input") ||
        oControl.isA("sap.m.ComboBox") ||
        oControl.isA("sap.m.Select") ||
        oControl.isA("sap.m.DatePicker")
    ) {
        oControl.setValueState(sap.ui.core.ValueState.None);
        oControl.setValueStateText("").setValue("");
    }

    if (oControl.getItems) {
        oControl.getItems().forEach(function (oItem) {
            this._resetInvoiceValueStates(oItem);
        }.bind(this));
    }

    if (oControl.getContent) {
        oControl.getContent().forEach(function (oChild) {
            this._resetInvoiceValueStates(oChild);
        }.bind(this));
    }
},
        onChangeInvoiceStatus: function () {
    if (!this.HM_Dialog) {
        this.HM_Dialog = sap.ui.xmlfragment(
            "sap.ui.com.project1.fragment.ManageInvoice",
            this
        );
        this.getView().addDependent(this.HM_Dialog);
    }
        this._resetInvoiceValueStates(this.HM_Dialog);

    this.getView().getModel("visiablityPlay").setData({
        Form: true,
        Table: false
    });
    var Data=this.getView().getModel("InvoiceTotalModel").getData();
    if ((Number(Data.DueAmount) || 0) <= 0) {
        MessageToast.show("This invoice has no outstanding due amount.");
        return;
    }
    this.getView().getModel("PaymentModel").setProperty("/TotalAmount", Number(Data.GrandTotal) || 0);
    this.getView().getModel("PaymentModel").setProperty("/DueAmount", Number(Data.DueAmount) || 0);
    this.getView().getModel("PaymentModel").setProperty("/OriginalDueAmount", Number(Data.DueAmount) || 0);
    this.getView().getModel("PaymentModel").setProperty("/ReceivedAmount", "");
    this.getView().getModel("PaymentModel").setProperty("/Currency", "INR");



    this.HM_Dialog.open();
},
  onPaymentModerefundChange: function (oEvent) {
                var oComboBox = oEvent.getSource();
                utils._LCstrictValidationComboBox(oComboBox, "ID");

                var sPaymentMode = oComboBox.getSelectedKey();

                if (sPaymentMode === "Cash") {
                    var oLoginData = this.getOwnerComponent().getModel("LoginModel").getData();


                    this.getView().getModel("RefundModel").setProperty("/TransactionId", oLoginData.EmployeeName);
                    sap.ui.getCore().byId("HM_id_TransactionID").setEditable(false)

                } else {
                    this.getView().getModel("RefundModel").setProperty("/TransactionId", "");
                    sap.ui.getCore().byId("HM_id_TransactionID").setEditable(true)
                }
            },
   HM_onPressRefundAmount: async function () {

                const isMandatoryValid =
                    // utils._LCvalidateMandatoryField(sap.ui.getCore().byId("HM_id_Refundpay"), "ID") &&
                    utils._LCstrictValidationComboBox(sap.ui.getCore().byId("HM_id_PaymentMode"), "ID") &&
                    utils._LCvalidateMandatoryField(sap.ui.getCore().byId("HM_id_TransactionID"), "ID") &&
                    utils._LCvalidateDate(sap.ui.getCore().byId("HM_id_ReceivedDate"), "ID");

                const isValid = isMandatoryValid
                if (!isValid) {
                    MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                    return;
                }

    const oView = this.getView();

    const oRefundModel = oView.getModel("RefundModel");
    const oTotalsModel = oView.getModel("InvoiceTotalModel");

    const oRefund = oRefundModel.getData() || {};
    const oTotals = oTotalsModel.getData() || {};

    // 1. VALIDATION

    const fRefundAmount = Number(oTotals.RefundAmount) || 0;

    if (fRefundAmount <= 0) {
        MessageToast.show("There is no refund amount available.");
        return;
    }

    if (!oRefund.PaymentMode) {
        MessageToast.show("Please select payment mode.");
        return;
    }

    if (!String(oRefund.TransactionId || "").trim()) {
        MessageToast.show(
            oRefund.PaymentMode === "Cash"
                ? "Please enter the person name."
                : "Please enter Transaction ID."
        );
        return;
    }

    if (!oRefund.ReceivedDate) {
        MessageToast.show("Please select refund date.");
        return;
    }

    const oRefundDate = this._parseInvoiceDate(
        oRefund.ReceivedDate
    );

    if (!oRefundDate) {
        MessageToast.show("Please enter a valid refund date.");
        return;
    }

    this.getBusyDialog();

    try {

        // 2. PAYMENT DETAILS

        const oLoginData =
            this.getOwnerComponent()
                .getModel("LoginModel")
                .getData() || {};

        const fReceivedAmount =
            Number(oTotals.RecievedAmount) || 0;

        const fGrandTotal =
            Number(oTotals.GrandTotal) || 0;

        const fPreviousRefund =
            Number(oTotals.RefundProcessed) || 0;

        const fNewRefundAmount = Number(
            (fPreviousRefund + fRefundAmount).toFixed(2)
        );

        const sRefundTransactionID =
            String(oRefund.TransactionId || "").trim();

        // 3. CREATE REFUND TRANSACTION

        const oRefundPayload = {
            data: {

                SubscriptionID: oTotals.SubscriptionID,

                InvNo: this._sInvoiceNo,

                TransactionID:
                    oRefund.PaymentMode !== "Cash"
                        ? sRefundTransactionID
                        : oLoginData.EmployeeName || sRefundTransactionID,

                Amount: fRefundAmount,

                PaymentMethod: oRefund.PaymentMode,

                PaymentGateway: "Manual",

                PaymentStatus: "Refunded",

                PaymentDate: this._toDatabaseDate(
                    oRefund.ReceivedDate
                ),

                SubTotal: Number(oTotals.SubTotal) || 0,

                CGST: Number(oTotals.CGST) || 0,

                SGST: Number(oTotals.SGST) || 0,

                IGST: Number(oTotals.IGST) || 0,

                TotalAmount: fGrandTotal,

                GrandTotal: fGrandTotal,

                RecievedAmount: fReceivedAmount,

                RefundProcessed: fNewRefundAmount,

                Status: "Payment Received"
            }
        };

        const oResponse = await this.ajaxCreateWithJQuery(
            "SubscriptionInvoicePayment",
            oRefundPayload
        );

        if (!oResponse || oResponse.success === false) {
            throw new Error(
                oResponse?.message || "Refund transaction failed."
            );
        }

        // 4. UPDATE REFUND TOTALS

        oTotalsModel.setProperty(
            "/RefundProcessed",
            fNewRefundAmount
        );

        // 5. RESET REFUND MODEL

        oRefundModel.setData({});

        // 6. CLOSE DIALOG

        if (this.oDialog) {
            this.oDialog.close();
        }

        // 7. RECALCULATE TOTALS

        this._recalculateInvoiceTotals();

        MessageToast.show("Refund recorded successfully.");

    } catch (oError) {

        console.error("Refund error:", oError);

        MessageToast.show(
            oError.message || "Unable to process refund."
        );

    } finally {

        this.closeBusyDialog();
    }
},
HM_onPressClose:function(){
    this.oDialog.close();

},

   CID_onPressrefundAmount: function () {
                var that = this;
                if (this.oDialog) {
                    this.oDialog.destroy();
                    this.oDialog = null;
                }
                var oView = that.getView();
                if (!that.oDialog) {
                    sap.ui.core.Fragment.load({
                        name: "sap.ui.com.project1.fragment.RefundAmount",
                        controller: that
                    }).then(function (oDialog) {
                        that.oDialog = oDialog;
                        oView.addDependent(oDialog);
                        oDialog.open();
                    });
                } else {
                    that.oDialog.open();
                }
                   this.getView().setModel(
              new JSONModel({}),"RefundModel"
               );
               var Data=this.getView().getModel("InvoiceTotalModel").getData()
               this.getView().getModel("RefundModel").setProperty("/RefundAmount",Data.RefundAmount)
            },
    onPaymentModeChange: function (oEvent) {
                var oComboBox = oEvent.getSource();
                utils._LCstrictValidationComboBox(oComboBox, "ID");

                var sPaymentMode = oComboBox.getSelectedKey();

                if (sPaymentMode === "Cash") {
                    var oLoginData = this.getOwnerComponent().getModel("LoginModel").getData();

                    this.getView().getModel("PaymentModel").setProperty(
                        "/ReceivedBy",
                        oLoginData.EmployeeName
                    );
                    sap.ui.getCore().byId("MI_id_TransactionID").setVisible(false)
                    sap.ui.getCore().byId("idrecivedby").setVisible(true)

                } else {
                    this.getView().getModel("PaymentModel").setProperty("/TransactionId", "");
                    sap.ui.getCore().byId("MI_id_TransactionID").setVisible(true)
                    sap.ui.getCore().byId("idrecivedby").setVisible(false)
                }
            },
CID_onPressVTranscation: async function () {

    if (!this.HM_Dialog) {
        this.HM_Dialog = sap.ui.xmlfragment(
            "sap.ui.com.project1.fragment.ManageInvoice",
            this
        );
        this.getView().addDependent(this.HM_Dialog);
    }

    this.getView().getModel("visiablityPlay").setData({
        Form: false,
        Table: true
    });

    this.getBusyDialog();

    try {

        var oResult = await this.ajaxReadWithJQuery("SubscriptionPayment", {
            InvNo: this._sInvoiceNo
        });

        var aPayments = oResult?.data || oResult || [];

        // Sort by PaymentDate (latest first)
        aPayments.sort(function (a, b) {
            return new Date(b.PaymentDate).getTime() -
                   new Date(a.PaymentDate).getTime();
        });

        var aData = aPayments.map(oPayment => ({
            ReceivedDate: oPayment.PaymentDate || "",
            TransactionId: oPayment.TransactionID || "",
            TotalAmount: oPayment.TotalAmount,
            Payment: oPayment.PaymentStatus === "Refunded" ? "Refunded" : "Paid",
            ReceivedAmount: Number(oPayment.Amount) || 0
        }));

        this.getView().setModel(
            new JSONModel({
                InvoicePaymentDetail: aData
            }),
            "PaymentDetailModel"
        );

        this.getView().getModel("PaymentModel")
            .setProperty("/Currency", "INR");

    } catch (error) {
        console.error("Payment history error:", error);
    } finally {
        this.closeBusyDialog();
    }

    this.HM_Dialog.open();
},
onPressInvClose:function(){
  this.HM_Dialog.close();
},

            // =====================================================    
            // DATE FUNCTIONS
            // =====================================================

            _parseInvoiceDate: function (vDate) {

                if (!vDate) {
                    return null;
                }

                if (
                    vDate instanceof Date &&
                    !isNaN(vDate.getTime())
                ) {
                    return new Date(
                        vDate.getFullYear(),
                        vDate.getMonth(),
                        vDate.getDate()
                    );
                }

                const sValue = String(vDate).trim();

                let aParts;

                // dd/MM/yyyy
                if (/^\d{2}\/\d{2}\/\d{4}$/.test(sValue)) {

                    aParts = sValue.split("/");

                    const oDate = new Date(
                        Number(aParts[2]),
                        Number(aParts[1]) - 1,
                        Number(aParts[0])
                    );

                    if (
                        oDate.getDate() !== Number(aParts[0]) ||
                        oDate.getMonth() !== Number(aParts[1]) - 1 ||
                        oDate.getFullYear() !== Number(aParts[2])
                    ) {
                        return null;
                    }

                    return oDate;
                }

                // yyyy-MM-dd
                if (/^\d{4}-\d{2}-\d{2}/.test(sValue)) {

                    aParts = sValue.substring(0, 10).split("-");

                    const oDate = new Date(
                        Number(aParts[0]),
                        Number(aParts[1]) - 1,
                        Number(aParts[2])
                    );

                    if (
                        oDate.getFullYear() !== Number(aParts[0]) ||
                        oDate.getMonth() !== Number(aParts[1]) - 1 ||
                        oDate.getDate() !== Number(aParts[2])
                    ) {
                        return null;
                    }

                    return oDate;
                }

                return null;
            },

            _formatInvoiceDate: function (vDate) {

                const oDate = this._parseInvoiceDate(vDate);

                if (!oDate) {
                    return "";
                }

                return [
                    String(oDate.getDate()).padStart(2, "0"),
                    String(oDate.getMonth() + 1).padStart(2, "0"),
                    oDate.getFullYear()
                ].join("/");
            },

            _toDatabaseDate: function (vDate) {

                const oDate = this._parseInvoiceDate(vDate);

                if (!oDate) {
                    return null;
                }

                return [
                    oDate.getFullYear(),
                    String(oDate.getMonth() + 1).padStart(2, "0"),
                    String(oDate.getDate()).padStart(2, "0")
                ].join("-");
            },

            _calculateInclusiveDays: function (
                vStart,
                vEnd
            ) {

                const oStart = this._parseInvoiceDate(vStart);
                const oEnd = this._parseInvoiceDate(vEnd);

                if (!oStart || !oEnd || oEnd < oStart) {
                    return 0;
                }

                const iStart = Date.UTC(
                    oStart.getFullYear(),
                    oStart.getMonth(),
                    oStart.getDate()
                );

                const iEnd = Date.UTC(
                    oEnd.getFullYear(),
                    oEnd.getMonth(),
                    oEnd.getDate()
                );

                return Math.round(
                    (iEnd - iStart) / 86400000
                ) + 1;
            },

            // =====================================================
            // ITEM CALCULATION
            // =====================================================

            _calculateItemTotal: function (oItem) {
                const fGross = Math.max(0, Number(oItem.GrossPrice) || 0);
                const fDiscount = Math.max(0, Number(oItem.Discount) || 0);
                const iDuration = this._calculateInclusiveDays(oItem.StartDate, oItem.EndDate);
                const sUnit = String(oItem.Unit || "Fix").trim().toLowerCase();

                // Fix = one-time amount; other units = rate multiplied by inclusive days.
                const fBaseAmount = sUnit === "fix" ? fGross : fGross * iDuration;
                return Number(Math.max(0, fBaseAmount - fDiscount).toFixed(2));
            },

   _recalculateInvoiceItem: function (oContext) {

    if (!oContext) return;

    const oModel = oContext.getModel();
    const sPath = oContext.getPath();
    const oItem = oContext.getObject();

    const oStart = this._parseInvoiceDate(oItem.StartDate);
    const oEnd = this._parseInvoiceDate(oItem.EndDate);

    if (oItem.StartDate && !oStart) {
        MessageBox.warning("Please enter a valid Start Date.",
             {
                      styleClass: "myUnifiedBtn"
                   }
        );
        return;
    }

    if (oItem.EndDate && !oEnd) {
        MessageBox.warning("Please enter a valid End Date.",
             {
                      styleClass: "myUnifiedBtn"
                   }
        );
        return;
    }

    if (oStart && oEnd && oEnd < oStart) {

        MessageBox.warning(
            "End Date cannot be earlier than Start Date.",
             {
                      styleClass: "myUnifiedBtn"
                   }
        );

        oModel.setProperty(
            sPath + "/EndDate",
            oItem.StartDate
        );

        oItem.EndDate = oItem.StartDate;

    }

    const iDays = this._calculateInclusiveDays(
        oItem.StartDate,
        oItem.EndDate
    );

    oModel.setProperty(
        sPath + "/Duration",
        iDays
            ? iDays + (iDays === 1 ? " Day" : " Days")
            : ""
    );

    const fGrossPrice = Math.max(
        0,
        Number(oItem.GrossPrice) || 0
    );

    const sUnit = String(
        oItem.Unit || "Fix"
    ).trim().toLowerCase();

    const fBaseAmount = sUnit === "fix"
        ? fGrossPrice
        : fGrossPrice * (iDays || 0);

    // Discount calculation
    const sDiscount = String(
        oItem.Discount ?? "0"
    ).trim();

    let fDiscountAmount = 0;

    if (sDiscount.includes("%")) {

        const fPercentage = Number(
            sDiscount.replace("%", "").trim()
        );

        if (
            !isFinite(fPercentage) ||
            fPercentage < 0 ||
            fPercentage > 100
        ) {
            MessageBox.warning("Please enter a valid discount percentage.",
                  {
                      styleClass: "myUnifiedBtn"
                   }
            );
            return;
        }

        fDiscountAmount =
            (fBaseAmount * fPercentage) / 100;

    } else {

        fDiscountAmount = Number(sDiscount) || 0;

        if (fDiscountAmount < 0) {
            MessageBox.warning("Discount cannot be negative.",
                   {
                      styleClass: "myUnifiedBtn"
                   }
            );
            return;
        }

    }

    fDiscountAmount = Math.min(
        fDiscountAmount,
        fBaseAmount
    );

    const fTotal = Math.max(
        0,
        fBaseAmount - fDiscountAmount
    );

    oModel.setProperty(
        sPath + "/DiscountAmount",
        Number(fDiscountAmount.toFixed(2))
    );

    oModel.setProperty(
        sPath + "/Total",
        Number(fTotal.toFixed(2))
    );

    this._recalculateInvoiceTotals();

},

           
_recalculateInvoiceTotals: function () {

    const oView = this.getView();

    const oItemModel = oView.getModel("SubDataModel");
    const oTotalsModel = oView.getModel("InvoiceTotalModel");

    if (!oItemModel || !oTotalsModel) {
        return;
    }

    const aItems = oItemModel.getData() || [];
    const oTotals = oTotalsModel.getData() || {};

    let fSubTotal = 0;
    let fTaxableTotal = 0;

    // 1. Calculate item totals
    aItems.forEach((oItem) => {

        const iDays = this._calculateInclusiveDays(
            oItem.StartDate,
            oItem.EndDate
        );

        oItem.Duration = iDays
            ? iDays + (iDays === 1 ? " Day" : " Days")
            : "";

        const fGrossPrice = Math.max(
            0,
            Number(oItem.GrossPrice) || 0
        );

        const sUnit = String(
            oItem.Unit || "Fix"
        ).trim().toLowerCase();

        const fBaseAmount = sUnit === "fix"
            ? fGrossPrice
            : fGrossPrice * (iDays || 0);

        // 2. Calculate discount
        const sDiscount = String(
            oItem.Discount ?? "0"
        ).trim();

        let fDiscountAmount = 0;

        if (sDiscount.includes("%")) {

            const fPercentage = Number(
                sDiscount.replace("%", "").trim()
            );

            if (
                isFinite(fPercentage) &&
                fPercentage >= 0 &&
                fPercentage <= 100
            ) {
                fDiscountAmount =
                    fBaseAmount * fPercentage / 100;
            }

        } else {

            fDiscountAmount = Math.max(
                0,
                Number(sDiscount) || 0
            );

        }

        fDiscountAmount = Math.min(
            fDiscountAmount,
            fBaseAmount
        );

        fDiscountAmount = Number(
            fDiscountAmount.toFixed(2)
        );

        const fItemTotal = Number(
            Math.max(
                0,
                fBaseAmount - fDiscountAmount
            ).toFixed(2)
        );

        oItem.DiscountAmount = fDiscountAmount;
        oItem.Total = fItemTotal;

        fSubTotal += fItemTotal;

        // 3. Taxable amount
        if (
            String(oItem.GSTApplicable || "YES")
                .trim()
                .toUpperCase() === "YES"
        ) {
            fTaxableTotal += fItemTotal;
        }

    });

    // 4. GST calculation
    const fGSTPercentage = Math.max(
        0,
        Number(oTotals.GSTPercentage) || 0
    );

    const fGST = Number(
        (fTaxableTotal * fGSTPercentage / 100).toFixed(2)
    );

    const bIntraState =
        String(oTotals.GSTType || "IGST")
            .trim()
            .toUpperCase() === "CGST/SGST";

    const fCGST = bIntraState
        ? Number((fGST / 2).toFixed(2))
        : 0;

    const fSGST = bIntraState
        ? Number((fGST - fCGST).toFixed(2))
        : 0;

    const fIGST = bIntraState ? 0 : fGST;

    // 5. Grand total
    fSubTotal = Number(fSubTotal.toFixed(2));

    const fGrandTotal = Number(
        (
            fSubTotal +
            fCGST +
            fSGST +
            fIGST
        ).toFixed(2)
    );

    // 6. Previous advance amount
    const fPreviousAmount = Math.max(
        0,
        Number(oTotals.AmountPaid) || 0
    );

    // 7. Current received amount
    const fReceivedAmount = Math.max(
        0,
        Number(
            oTotals.RecievedAmount ??
            oTotals.ReceivedAmount
        ) || 0
    );

    // 8. Already refunded amount
    const fRefundedAmount = Math.max(
        0,
        Number(oTotals.RefundProcessed) || 0
    );

    // 9. Total received amount
    const fTotalReceived = Number(
        (
            fReceivedAmount
        ).toFixed(2)
    );

    // 10. Due amount
    const fDueAmount = Number(
        Math.max(
            0,
            (fGrandTotal - fTotalReceived) + fRefundedAmount
        ).toFixed(2)
    );

    // 11. Remaining refundable amount
    const fRefundAmount = Number(
        Math.max(
            0,
            fTotalReceived -
            fGrandTotal -
            fRefundedAmount
        ).toFixed(2)
    );

    // 12. Invoice status
    let sStatus = "";

    if (fDueAmount > 0) {

        sStatus = fTotalReceived > 0
            ? "Payment Partially"
            : "";

    } else if (fRefundedAmount > 0) {

        sStatus = "Payment Received";

    } else {

        sStatus = "Payment Received";

    }

    // 13. Refresh item model
    oItemModel.refresh(true);

    // 14. Update invoice totals model

    oTotalsModel.setProperty(
        "/SubTotal",
        fSubTotal
    );

    oTotalsModel.setProperty(
        "/CGST",
        fCGST
    );

    oTotalsModel.setProperty(
        "/SGST",
        fSGST
    );

    oTotalsModel.setProperty(
        "/IGST",
        fIGST
    );

    oTotalsModel.setProperty(
        "/GrandTotal",
        fGrandTotal
    );

    oTotalsModel.setProperty(
        "/AmountPaid",
        fPreviousAmount
    );

    oTotalsModel.setProperty(
        "/RecievedAmount",
        fReceivedAmount
    );

    oTotalsModel.setProperty(
        "/RefundedAmount",
        fRefundedAmount
    );

    oTotalsModel.setProperty(
        "/DueAmount",
        fDueAmount
    );

    oTotalsModel.setProperty(
        "/RefundAmount",
        fRefundAmount
    );

    oTotalsModel.setProperty(
        "/Status",
        sStatus
    );

    oTotalsModel.refresh(true);

},


            // =====================================================
            // EDIT
            // =====================================================

            CID_onPressEdit: function () {

                const oView = this.getView();

                const aItems =
                    oView.getModel("SubDataModel").getData() || [];

                this._aOriginalItems =
                    JSON.parse(JSON.stringify(aItems));

                this._oOriginalTotals =
                    JSON.parse(
                        JSON.stringify(
                            oView.getModel(
                                "InvoiceTotalModel"
                            ).getData() || {}
                        )
                    );

                this._aDeletedItemIDs = [];

                oView.getModel("InvoiceUIModel")
                    .setProperty("/IsEditing", true);
            },

            // =====================================================
            // CANCEL
            // =====================================================

            CID_onPressCancel: function () {

                const oView = this.getView();

                if (this._aOriginalItems) {

                    oView.getModel("SubDataModel").setData(
                        JSON.parse(
                            JSON.stringify(this._aOriginalItems)
                        )
                    );
                }

                if (this._oOriginalTotals) {

                    oView.getModel("InvoiceTotalModel").setData(
                        JSON.parse(
                            JSON.stringify(this._oOriginalTotals)
                        )
                    );
                }

                this._aDeletedItemIDs = [];

                oView.getModel("InvoiceUIModel")
                    .setProperty("/IsEditing", false);

                oView.getModel("SubDataModel").refresh(true);

                oView.getModel("InvoiceTotalModel").refresh(true);

                MessageToast.show("Changes cancelled.");
            },

            // =====================================================
            // ADD ITEM
            // =====================================================

          
CID_onPressAddInvoiceItems: function () {

    const oView = this.getView();
    const oModel = oView.getModel("SubDataModel");

    const aItems = oModel.getData() || [];

    const iNextIndex = aItems.reduce(
        (iMax, oItem) => Math.max(
            iMax,
            Number(oItem.IndexNo) || 0
        ),
        0
    ) + 1;

    const sToday = this._formatInvoiceDate(new Date());
  const oTomorrow = new Date();
oTomorrow.setDate(oTomorrow.getDate() + 1);

const send = this._formatInvoiceDate(oTomorrow);

    aItems.push({

        ItemID: null,
        IndexNo: iNextIndex,

        Particulars: "",
        SAC: "996322",

        GSTApplicable: "YES",

        StartDate: sToday,
        EndDate: sToday,

        GrossPrice: 0,
        Unit: "Fix",

        Duration: "1 Day",

        Discount: 0,
        Total: 0
    });

    oModel.setData(aItems);
    oModel.refresh(true);

    this._recalculateInvoiceTotals();
},


            // =====================================================
            // DELETE ITEM
            // =====================================================

     CID_onPressDelete: async function () {

    const oTable = this.byId("CID_id_TableInvoiceItem");
    const aSelectedItems = oTable.getSelectedItems();

    if (!aSelectedItems.length) {
        MessageToast.show("Please select at least one item to delete.");
        return;
    }

    const oModel = this.getView().getModel("SubDataModel");
    const aItems = oModel.getData() || [];

    const aRowsToDelete = aSelectedItems
        .map(oRow => {
            const oContext = oRow.getBindingContext("SubDataModel");
            return oContext && oContext.getObject();
        })
        .filter(Boolean);

    // Collect existing ItemIDs
    const aItemIDs = aRowsToDelete
        .map(oItem => oItem.ItemID || oItem.ID)
        .filter(vID => vID !== undefined && vID !== null && vID !== "");

    // Delete logic
    const fnDeleteItems = async () => {

        try {

            // Delete existing items from backend
            if (aItemIDs.length > 0) {
                 this.getBusyDialog()
                await this.ajaxDeleteWithJQuery(
                    "HM_DeleteSubscriptionInvoice",
                    {
                        filters: {
                            ItemID: aItemIDs
                        }
                    }
                );
                this.closeBusyDialog()
            }

            // Remove selected rows from UI
            const aRemaining = aItems.filter(
                oItem => !aRowsToDelete.includes(oItem)
            );

            oModel.setData(aRemaining);

            oTable.removeSelections(true);

            this._recalculateInvoiceTotals();

            MessageToast.show("Selected invoice items deleted successfully.");

        } catch (error) {

            console.error(error);
            MessageBox.error("Failed to delete invoice items.");

        }
    };

    // Show confirmation only when existing ItemID is available
    if (aItemIDs.length > 0) {

        MessageBox.confirm(
            "Are you sure you want to delete the selected invoice items?",
            {
                title: "Confirm Delete",
                actions: [
                    MessageBox.Action.OK,
                    MessageBox.Action.CANCEL
                ],
                styleClass: "myUnifiedBtn",

                onClose: async function (sAction) {

                    if (sAction === MessageBox.Action.OK) {
                        await fnDeleteItems();
                    }

                }
            }
        );

    } else {

        // Newly added items: delete directly without confirmation
        await fnDeleteItems();

    }

},

            // =====================================================
            // DATE CHANGE
            // =====================================================

            onInvoiceDateChange: function (oEvent) {

                const oContext = oEvent.getSource()
                    .getBindingContext("SubDataModel");

                if (!oContext) {
                    return;
                }

                this._recalculateInvoiceItem(oContext);
            },

            // =====================================================
            // LIVE PRICE / DISCOUNT CHANGE
            // =====================================================

          onInvoiceItemValueLiveChange: function (oEvent) {

    const oSource = oEvent.getSource();
    const oContext = oSource.getBindingContext("SubDataModel");

    if (!oContext) {
        return;
    }

    const sPath = oContext.getPath();

    const oBindingInfo = oSource.getBindingInfo("value");

    if (!oBindingInfo || !oBindingInfo.parts || !oBindingInfo.parts.length) {
        return;
    }

    const sProperty = oBindingInfo.parts[0].path;

    const sValue = oEvent.getParameter("value");

    oContext.getModel().setProperty(
        sPath + "/" + sProperty,
        sValue
    );

    this._recalculateInvoiceItem(oContext);
},

            // =====================================================
            // PRICE / DISCOUNT CHANGE
            // =====================================================

            onInvoiceItemValueChange: function (oEvent) {

                const oContext = oEvent.getSource()
                    .getBindingContext("SubDataModel");

                if (!oContext) {
                    return;
                }

                this._recalculateInvoiceItem(oContext);
            },

            // =====================================================
            // UNIT CHANGE
            // =====================================================

            onChangeUnitText: function (oEvent) {

                const oContext = oEvent.getSource()
                    .getBindingContext("SubDataModel");

                if (!oContext) {
                    return;
                }

                const oItem = oContext.getObject();

                const sSelected =
                    oEvent.getSource().getSelectedKey() ||
                    oEvent.getSource().getValue();

                oItem.Unit = sSelected;

                // Recalculate duration and total based on selected Unit
                this._recalculateInvoiceItem(oContext);

                this.getView()
                    .getModel("SubDataModel")
                    .refresh(true);

                this._recalculateInvoiceTotals();
            },

            // =====================================================
            // GST CHANGE
            // =====================================================

            onGSTApplicableChange: function (oEvent) {

                const oContext = oEvent.getSource()
                    .getBindingContext("SubDataModel");

                if (!oContext) {
                    return;
                }

                const oItem = oContext.getObject();

                const sValue =
                    oEvent.getSource().getSelectedKey() ||
                    oEvent.getSource().getValue();

                oItem.GSTApplicable =
                    String(sValue).toUpperCase();

                this._recalculateInvoiceTotals();
            },

            // =====================================================
            // SAVE INVOICE
            // =====================================================

  CID_onPressSave: async function () {

    const oView = this.getView();

    const oUIModel = oView.getModel("InvoiceUIModel");

    if (oUIModel.getProperty("/IsSaving")) {
        return;
    }

    const aItems = oView.getModel("SubDataModel").getData() || [];

    if (!aItems.length) {
        MessageBox.warning("Add at least one invoice item before saving.",
               {
                      styleClass: "myUnifiedBtn"
                   }
        );
        return;
    }

    // VALIDATION

    for (let i = 0; i < aItems.length; i++) {

        const oItem = aItems[i];

        if (!String(oItem.Particulars || "").trim()) {
            MessageBox.warning(
                "Please enter Particulars for item " + (i + 1) + ".",
                   {
                      styleClass: "myUnifiedBtn"
                   }
            );
            return;
        }

        if (
            oItem.GrossPrice === "" ||
            !isFinite(Number(oItem.GrossPrice)) ||
            Number(oItem.GrossPrice) < 0
        ) {
            MessageBox.warning(
                "Please enter a valid Gross Price for item " + (i + 1) + ".",
                   {
                      styleClass: "myUnifiedBtn"
                   }
            );
            return;
        }

        if (
            oItem.Discount === "" ||
            !isFinite(Number(oItem.Discount)) ||
            Number(oItem.Discount) < 0
        ) {
            MessageBox.warning(
                "Please enter a valid Discount for item " + (i + 1) + ".",
                   {
                      styleClass: "myUnifiedBtn"
                   }
            );
            return;
        }

        const oStart = this._parseInvoiceDate(oItem.StartDate);
        const oEnd = this._parseInvoiceDate(oItem.EndDate);

        if (!oStart || !oEnd) {
            MessageBox.warning(
                "Please enter valid dates for item " + (i + 1) + ".",
                   {
                      styleClass: "myUnifiedBtn"
                   }
            );
            return;
        }

        if (oEnd < oStart) {
            MessageBox.warning(
                "End Date cannot be earlier than Start Date for item " + (i + 1) + ".",
                   {
                      styleClass: "myUnifiedBtn"
                   }
            );
            return;
        }

        const fItemBase = String(oItem.Unit || "Fix").trim().toLowerCase() === "fix"
            ? Number(oItem.GrossPrice)
            : Number(oItem.GrossPrice) * this._calculateInclusiveDays(oItem.StartDate, oItem.EndDate);

        if (Number(oItem.Discount) > fItemBase) {
            MessageBox.warning(
                "Discount cannot exceed the gross amount for item " + (i + 1) + ".",
                   {
                  styleClass: "myUnifiedBtn"
                        }
            );
            return;
        }
    }

    this._recalculateInvoiceTotals();

    const oTotals = oView.getModel("InvoiceTotalModel").getData();

    const fGrandTotal = Number(oTotals.GrandTotal) || 0;
const fPreviousAmount = Number(oTotals.AmountPaid) || 0;
const fReceivedAmount = Number(oTotals.RecievedAmount) || 0;

const fTotalPaid = fPreviousAmount + fReceivedAmount;

const fDueAmount = Math.max(
    0,
    fGrandTotal - fTotalPaid
);

let sPaymentStatus = "";

if (fDueAmount <= 0 && fGrandTotal > 0) {
    sPaymentStatus = "Payment Received";
} 
else if (fTotalPaid > 0) {
    sPaymentStatus = "Payment Partially";
}

    // ITEM PAYLOAD

    const aPayloadItems = aItems.map((oItem, iIndex) => ({

        ...oItem,

        ItemID: oItem.ItemID || oItem.ID || null,

        InvoiceNo: this._sInvoiceNo,
        
        SAC: oItem.SAC || "996322",

        GSTApplicable: String(
            oItem.GSTApplicable || "YES"
        ).toUpperCase(),

        StartDate: this._toDatabaseDate(oItem.StartDate),

        EndDate: this._toDatabaseDate(oItem.EndDate),

        GrossPrice: Number(oItem.GrossPrice) || 0,

        Discount: Number(oItem.Discount) || 0,

        Total: Number(oItem.Total) || 0,

        Duration: oItem.Duration || ""

    }));

    // HEADER PAYLOAD

    const oHeaderPayload = {

        ...this._oInvoiceHeader,

        InvoiceNo: this._sInvoiceNo,

        SubTotal: Number(oTotals.SubTotal) || 0,

        GSTPercentage: Number(oTotals.GSTPercentage) || 0,

        CGST: Number(oTotals.CGST) || 0,

        SGST: Number(oTotals.SGST) || 0,

        IGST: Number(oTotals.IGST) || 0,

        GrandTotal: Number(oTotals.GrandTotal) || 0,
        PreviousAmount: Number(oTotals.AmountPaid) || 0,
        RecievedAmount: Number(oTotals.RecievedAmount) || 0,
        Status:sPaymentStatus
    };

    const oPayload = {

        InvoiceNo: this._sInvoiceNo,

        InvoiceHeader: oHeaderPayload,

        InvoiceItems: aPayloadItems

    };

    oUIModel.setProperty("/IsSaving", true);

    this.getBusyDialog();

    try {

        // UPDATE HEADER AND INSERT/UPDATE ITEMS

     const oResponse = await this.ajaxUpdateWithJQuery(
    "SubscriptionInvoiceDetails",
    {
        data: oPayload
    }
);

        if (oResponse && oResponse.success === false) {
            throw new Error(
                oResponse.message || "Invoice update failed."
            );
        }

        MessageToast.show("Invoice updated successfully.");

        this._aOriginalItems = null;
        this._oOriginalTotals = null;

        // RELOAD INVOICE

        await this._onRouteMatched({

            getParameter: function (sName) {

                if (sName === "arguments") {
                    return {
                        sPath: encodeURIComponent(this._sInvoiceNo),
                        UserID:this.nUserID,
                        from:"Invoice"
                    };
                }

                return null;

            }.bind(this)

        });

    } catch (oError) {

        console.error("Invoice update failed:", oError);

        MessageBox.error(
            oError.message || "Unable to update invoice."
        );

    } finally {

        oUIModel.setProperty("/IsSaving", false);

        this.closeBusyDialog();
    }
},



            // =====================================================
            // PDF GENERATION
            // =====================================================

           
CID_onPressGeneratePdf: async function () {

    try {

        this.getBusyDialog();

        const { jsPDF } = window.jspdf;
        const oView = this.getView();

        // MODELS

        const oLogin =
            oView.getModel("LoginModel")?.getData() || {};

        const oCustomer =
            oView.getModel("SelectedCustomerModel")?.getData() || {};

        const aItems =
            oView.getModel("SubDataModel")?.getData() || [];

        const oTotals =
            oView.getModel("InvoiceTotalModel")?.getData() || {};

        const oCompanyModel =
            oView.getModel("CompanyDetailsModel")?.getData() || {};

        const CompanyData = Array.isArray(oCompanyModel)
            ? (oCompanyModel[0] || {})
            : oCompanyModel;

        if (!aItems.length) {
            throw new Error("No invoice items found.");
        }

        const Res_no =
            oTotals.InvoiceNo ||
            this._sInvoiceNo ||
            "INV001";

        const SubscriptionID =
            oTotals.SubscriptionID 

        const margin = 15;

        const doc = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4"
        });

        const pageWidth =
            doc.internal.pageSize.getWidth();

        const pageHeight =
            doc.internal.pageSize.getHeight();

        const usableWidth =
            pageWidth - (2 * margin);

        let currentY = 0;

        // HELPERS

        const formatAmount = function (value) {

            const amount = Number(value) || 0;

            return formatter.fromatNumber(
                amount.toFixed(2)
            );
        };

        const formatDate = (value) => {

            const sDate =
                this._formatInvoiceDate(value);

            return sDate || "-";
        };

        const getNumber = (value) =>
            Number(value) || 0;

        const getImageBase64 = function (imageData) {

            if (!imageData) {
                return null;
            }

            if (typeof imageData === "string") {

                return imageData.startsWith("data:image/")
                    ? imageData
                    : "data:image/png;base64," + imageData;
            }

            if (
                typeof imageData === "object" &&
                imageData.type === "Buffer" &&
                Array.isArray(imageData.data)
            ) {

                const bytes =
                    new Uint8Array(imageData.data);

                let binary = "";

                bytes.forEach((byte) => {
                    binary += String.fromCharCode(byte);
                });

                return "data:image/png;base64," +
                    btoa(binary);
            }

            if (
                typeof imageData === "object" &&
                Array.isArray(imageData.data)
            ) {

                const bytes =
                    new Uint8Array(imageData.data);

                let binary = "";

                bytes.forEach((byte) => {
                    binary += String.fromCharCode(byte);
                });

                return "data:image/png;base64," +
                    btoa(binary);
            }

            return null;
        };

        // AMOUNTS

        const fSubTotal =
            getNumber(oTotals.SubTotal);

        const fGSTPercentage =
            getNumber(oTotals.GSTPercentage);

        const fCGST =
            getNumber(oTotals.CGST);

        const fSGST =
            getNumber(oTotals.SGST);

        const fIGST =
            getNumber(oTotals.IGST);

        const fGrandTotal =
            getNumber(oTotals.GrandTotal);

        const fPreviousAmount =
            getNumber(
                oTotals.AmountPaid
            );

        const fReceivedAmount =
            getNumber(
                oTotals.RecievedAmount ??
                oTotals.ReceivedAmount
            );

        // DUE AMOUNT CALCULATION

        const fDueAmount = Math.max(
            0,
            fGrandTotal -
            fPreviousAmount -
            fReceivedAmount
        );

        const sGSTType =
            oTotals.GSTType || "IGST";

        const sCurrency =
            aItems[0].Currency ||
            "INR";

        // HEADER

        const headerMargin = 25.4;

        doc.setFont("times", "bold");
        doc.setFontSize(14);

        doc.text(
            "TAX - INVOICE",
            pageWidth - 18,
            headerMargin,
            { align: "right" }
        );

        const companyImage =
            getImageBase64(CompanyData.companylogo);

        if (companyImage) {

            try {

                doc.addImage(
                    companyImage,
                    "PNG",
                    margin,
                    headerMargin - 4,
                    40,
                    30
                );

            } catch (e) {

                console.warn("Logo could not be added:", e);
            }
        }

        // INVOICE DETAILS

        currentY = headerMargin + 10;

        const columnWidths = [40, 40];

        const rightAlignX =
            pageWidth - 23 -
            columnWidths[0] -
            columnWidths[1];

        doc.setFontSize(12);
        doc.setFont("times", "bold");

        const detailsTable = [

               {
                label: "Subscription ID :",
                value: SubscriptionID
            },

            {
                label: "Invoice No :",
                value: Res_no
            },

            {
                label: "Invoice Date :",
                value: formatDate(
                    oTotals.InvoiceDate ||
                    oCustomer.InvoiceDate ||
                    new Date()
                )
            }

        ];

        detailsTable.forEach((row) => {

            doc.text(
                row.label,
                rightAlignX + columnWidths[0] -
                doc.getTextWidth(row.label),
                currentY + 5
            );

            doc.text(
                String(row.value),
                rightAlignX + columnWidths[0] + 5,
                currentY + 5
            );

            currentY += 6.5;

        });

        // CUSTOMER DETAILS

        currentY += 15;

        doc.setFont("times", "bold");
        doc.setFontSize(11);

        doc.text("To,", margin, currentY);

        currentY += 5;

        doc.setFont("times", "normal");
        doc.setFontSize(12);

        const sCustomerName =
            oCustomer.CustomerName ||
            oCustomer.UserName ||
            oLogin.CustomerName ||
            oLogin.UserName ||
            "-";

        doc.text(
            "Name : " + sCustomerName,
            margin,
            currentY
        );

        currentY += 5;

        const sAddress =
            oCustomer.Address ||
            oCustomer.PermanentAddress ||
            oLogin.Address ||
            oLogin.PermanentAddress ||
            "";

        if (sAddress) {

            const addressLines =
                doc.splitTextToSize(
                    sAddress,
                    usableWidth / 2 - 10
                );

            doc.text(
                addressLines,
                margin,
                currentY
            );

            currentY += addressLines.length * 5;
        }

        const sGSTIN =
            oCustomer.GSTIN ||
            oCustomer.GSTNo ||
            oLogin.GSTIN ||
            "";

        if (sGSTIN) {

            doc.text(
                "GSTIN : " + sGSTIN,
                margin,
                currentY
            );

            currentY += 5;
        }

        const sMobile =
            oCustomer.MobileNo ||
            oCustomer.MobileNumber ||
            oLogin.MobileNo ||
            "";

        if (sMobile) {

            doc.text(
                "Mobile No : " + sMobile,
                margin,
                currentY
            );

            currentY += 5;
        }

        const sEmail =
            oCustomer.EmailID ||
            oCustomer.CustomerEmail ||
            oLogin.EmailID ||
            "";

        if (sEmail) {

            doc.text(
                "Email : " + sEmail,
                margin,
                currentY
            );

            currentY += 5;
        }

        currentY += 8;

        // INVOICE ITEMS TABLE

        const packageHead = [[
            "Sl.No.",
            "Particulars",
            "SAC",
            "Taxable",
            "Start / End Date",
            "Gross Price",
            "Discount",
            "Total"
        ]];

        const packageBody = aItems.map(
            (item, index) => {

                const fGrossPrice =
                    getNumber(item.GrossPrice);

                const fDiscount =
                    getNumber(item.Discount);

                const fTotal =
                    getNumber(item.Total);

                return [

                    index + 1,

                    item.Particulars ||
                    item.PackageName ||
                    "-",

                    item.SAC || "996322",

                    item.GSTApplicable || "YES",

                        formatDate(item.StartDate) + "\n" +
        formatDate(item.EndDate),

                    formatAmount(fGrossPrice),

                    formatAmount(fDiscount),

                    formatAmount(fTotal)

                ];
            }
        );

        doc.autoTable({

            startY: currentY,

            head: packageHead,

            body: packageBody,

            theme: "grid",

            pageBreak: "auto",

            rowPageBreak: "auto",

            styles: {

                font: "times",
                fontSize: 11,
                cellPadding: 2,
                lineWidth: 0.5,
                lineColor: [30, 30, 30],
                halign: "center",
                overflow: "linebreak"

            },

            headStyles: {

                fillColor: [20, 170, 183],
                textColor: [255, 255, 255],
                fontStyle: "bold",
                fontSize: 11

            },

            columnStyles: {

                0: { cellWidth: 14 },
                1: { cellWidth: 38, halign: "left" },
                2: { cellWidth: 16 },
                3: { cellWidth: 18 },
                4: { cellWidth: 28 },
                5: { cellWidth: 25, halign: "right" },
                6: { cellWidth: 22, halign: "right" },
                7: { cellWidth: 24, halign: "right" }

            }

        });

        currentY =
            doc.lastAutoTable.finalY + 8;

        // PRICE SUMMARY

        const summaryBody = [[

            "Sub-Total (" + sCurrency + ") :",

            formatAmount(fSubTotal)

        ]];

        // GST DETAILS

        if (sGSTType === "CGST/SGST") {

            summaryBody.push(

                [
                    "CGST (" +
                    (fGSTPercentage / 2) +
                    "%) (" + sCurrency + ") :",

                    formatAmount(fCGST)
                ],

                [
                    "SGST (" +
                    (fGSTPercentage / 2) +
                    "%) (" + sCurrency + ") :",

                    formatAmount(fSGST)
                ]

            );

        } else {

            summaryBody.push([

                "IGST (" +
                fGSTPercentage +
                "%) (" + sCurrency + ") :",

                formatAmount(fIGST)

            ]);

        }
 
        // PREVIOUS AMOUNT

        if (fPreviousAmount > 0) {

            summaryBody.push([

                "Balance Amount (" +
                sCurrency + ") :",

                formatAmount(fPreviousAmount)

            ]);

        }


        if (fDueAmount > 0) {

            summaryBody.push([

                "Due Amount (" + sCurrency + ") :",

                formatAmount(fDueAmount)

            ]);

        }
        // GRAND TOTAL

        const totalRowIndex =
            summaryBody.length;

        summaryBody.push([

            "Grand Total (" + sCurrency + ") :",

            formatAmount(fGrandTotal)

        ]);

        // DUE AMOUNT ONLY WHEN GREATER THAN ZERO

     

        doc.autoTable({

            startY: currentY,

            head: [],

            body: summaryBody,

            theme: "plain",

            styles: {

                font: "times",
                fontSize: 10,
                halign: "right",
                cellPadding: 2.5

            },

            columnStyles: {

                0: {
                    halign: "right",
                    cellWidth: 45
                },

                1: {
                    halign: "right",
                    cellWidth: 35
                }

            },

            margin: {

                left: 120,
                right: margin,
                bottom: 25

            },

            didParseCell: function (data) {

                // LINE ABOVE GRAND TOTAL

                if (
                    data.row.index === totalRowIndex
                ) {

                    data.cell.styles.lineWidth = {
                        top: 0.5,
                        right: 0,
                        bottom: 0,
                        left: 0
                    };

                    data.cell.styles.lineColor = [
                        0, 0, 0
                    ];

                    data.cell.styles.fontStyle = "bold";
                }

             

            }

        });

        currentY =
            doc.lastAutoTable.finalY + 10;

        // AMOUNT IN WORDS

        if (currentY + 20 > pageHeight - 35) {

            doc.addPage();

            currentY = 20;
        }

        doc.setFont("times", "bold");
        doc.setFontSize(11);

        doc.text(
            "Amount in Words :",
            margin,
            currentY
        );

        currentY += 6;

        doc.setFont("times", "normal");

        const words =
            await this.convertNumberToWords(
                fGrandTotal,
                sCurrency
            );

        const amountLines =
            doc.splitTextToSize(
                words || "",
                usableWidth
            );

        doc.text(
            amountLines,
            margin,
            currentY
        );

        currentY +=
            amountLines.length * 5 + 10;

        // TRANSACTION HISTORY

        const oResult =
            await this.ajaxReadWithJQuery(
                "SubscriptionPayment",
                {
                    InvNo: this._sInvoiceNo
                }
            );

        // GET PAYMENT DATA

        let aTransactions =
            oResult?.data?.value ||
            oResult?.data ||
            oResult?.value ||
            oResult ||
            [];

        if (!Array.isArray(aTransactions)) {
            aTransactions = [];
        }

        // PAYMENT DETAIL MODEL

        const aData = aTransactions.map(oPayment => ({

            ReceivedDate:
                oPayment.PaymentDate || "",

            TransactionId:
                oPayment.TransactionID ||
                oPayment.TransactionId ||
                "",

            TotalAmount:
                oPayment.TotalAmount || 0,

            Payment:
                oPayment.Status || "Paid",

            ReceivedAmount:
                Number(oPayment.Amount) || 0

        }));

        this.getView().setModel(
            new JSONModel({
                InvoicePaymentDetail: aData
            }),
            "PaymentDetailModel"
        );

        // SORT TRANSACTIONS

        aTransactions.sort((a, b) =>
            new Date(b.PaymentDate || 0) -
            new Date(a.PaymentDate || 0)
        );

        if (currentY + 40 > pageHeight - 35) {

            doc.addPage();

            currentY = 20;
        }

        doc.setFont("times", "bold");
        doc.setFontSize(11);

        doc.text(
            "Transaction History",
            margin,
            currentY
        );

        currentY += 6;

        const transactionBody =
            aTransactions.length
                ? aTransactions.map(
                    (item, index) => [

                        index + 1,

                        formatDate(item.PaymentDate),

                        item.PaymentMethod ||
                        item.PaymentType ||
                        "-",

                        item.TransactionID ||
                        item.TransactionId ||
                        "-",

                        item.PaymentStatus==="Success" ? "Paid":"Refunded",

                        `${formatAmount(item.Amount)} ${item.Currency || sCurrency}`

                        

                    ]
                )
                : [[
                    "-",
                    "-",
                    "-",
                    "-",
                    "No transactions found",
                    "-"
                ]];

        doc.autoTable({

            startY: currentY,

            head: [[
                "Sl.No.",
                "Date",
                "Payment Type",
                "Transaction ID / Recived By",
                "Status",
                "Amount"
            ]],

            body: transactionBody,

            theme: "grid",

            pageBreak: "auto",

            rowPageBreak: "auto",

            headStyles: {

                fillColor: [20, 170, 183],
                textColor: [255, 255, 255],
                fontStyle: "bold",
                fontSize: 11

            },

            styles: {

                font: "times",
                fontSize: 11,
                cellPadding: 2.5,
                lineWidth: 0.5,
                lineColor: [30, 30, 30],
                halign: "center",
                overflow: "linebreak"

            },

            columnStyles: {

                0: { cellWidth: 15 },
                1: { cellWidth: 23 },
                2: { cellWidth: 32 },
                3: { cellWidth: 48 },
                4: { cellWidth: 28 },
                5: { cellWidth: 39,halign: "right"}

            }

        });

        currentY =
            doc.lastAutoTable.finalY + 10;

        // SIGNATURE

        const signatureHeight = 45;

        if (
            currentY + signatureHeight >
            pageHeight - 35
        ) {

            doc.addPage();

            currentY = 20;
        }

        currentY += 5;

        const signatureRightX =
            pageWidth - margin;

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);

        doc.text(
            "For: " +
            (CompanyData.companyName || ""),
            signatureRightX,
            currentY + 5,
            { align: "right" }
        );

        const signatureImg =
            getImageBase64(CompanyData.signature);

        if (signatureImg) {

            try {

                doc.addImage(
                    signatureImg,
                    "PNG",
                    signatureRightX - 35,
                    currentY + 7,
                    40,
                    12
                );

            } catch (e) {

                console.warn(
                    "Signature could not be added:",
                    e
                );
            }
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);

        doc.text(
            CompanyData.headOfCompany || "",
            signatureRightX,
            currentY + 23,
            { align: "right" }
        );

        doc.setFont("times", "normal");
        doc.setFontSize(11);

        doc.text(
            "Thank you for choosing us.",
            margin,
            currentY + 30
        );

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);

        doc.text(
            CompanyData.designation || "",
            signatureRightX,
            currentY + 28,
            { align: "right" }
        );

        // FOOTER

        const totalPages =
            doc.internal.getNumberOfPages();

        for (
            let i = 1;
            i <= totalPages;
            i++
        ) {

            doc.setPage(i);

            this.addFooter(
                doc,
                CompanyData,
                pageWidth,
                pageHeight,
                i,
                totalPages
            );
        }

        // DOWNLOAD

        const sFileName =
            (
                "Subscription_Invoice_" +
                Res_no
            ).replace(
                /[\\/:*?"<>| ]+/g,
                "_"
            ) + ".pdf";


            if(this.flag===true){
             doc.save(sFileName);
              MessageToast.show(
            "Invoice downloaded successfully."
        );
            }

          return doc.output("datauristring").split(",")[1];


    } catch (oError) {

        console.error(
            "Invoice PDF Generation Error:",
            oError
        );

        MessageBox.error(
            oError.message ||
            "Unable to generate invoice."
        );

    } finally {

        this.closeBusyDialog();

    }

},


            // =====================================================
            // PDF FOOTER
            // =====================================================

            addFooter: function (
                doc,
                oCompanyDetailsModel,
                pageWidth,
                pageHeight,
                currentPage,
                totalPages
            ) {

                const footerHeight = 18;

                const footerYPosition =
                    pageHeight - footerHeight;

                const company = oCompanyDetailsModel || {};

                doc.setFillColor(15, 153, 166);

                doc.rect(
                    0,
                    footerYPosition,
                    pageWidth,
                    footerHeight,
                    "F"
                );

                doc.setFont("helvetica", "normal");

                doc.setTextColor(255, 255, 255);

                const textYPosition =
                    footerYPosition + 5;

                const lineHeight = 5;

                let currentYPosition = textYPosition;

                if (company.city) {

                    doc.setFontSize(9);

                    doc.text(
                        "SUBJECT TO " +
                        company.city.toUpperCase() +
                        " JURISDICTION",
                        pageWidth / 2,
                        currentYPosition,
                        { align: "center" }
                    );

                    currentYPosition += lineHeight;
                }

                const gstValue = company.gstin || "NA";

                doc.setFontSize(10);

                doc.text(
                    "GSTIN : " + gstValue,
                    pageWidth - 5,
                    currentYPosition,
                    { align: "right" }
                );

                if (company.longAddress) {

                    let fullAddress = company.longAddress;

                    if (company.mobileNo) {

                        fullAddress +=
                            ", Mobile No : " +
                            company.mobileNo;
                    }

                    const addressLines =
                        doc.splitTextToSize(
                            fullAddress,
                            pageWidth - 100
                        );

                    let addressY =
                        textYPosition + 5;

                    addressLines.forEach((line) => {

                        doc.text(
                            line,
                            5,
                            addressY
                        );

                        addressY += lineHeight;

                    });
                }

                doc.setTextColor(0, 0, 0);


            },

            // =====================================================
            // NAVIGATION
            // =====================================================

            onNavBack: function () {
                var SubscriptionID=this.getView().getModel("InvoiceTotalModel").getData().SubscriptionID
              if(this.from==="Invoice"){
              this.getOwnerComponent()
                    .getRouter()
                    .navTo("RouteSubscriptionInvoice");
            }else{
                   this.getOwnerComponent()
                    .getRouter()
                    .navTo("RouteSubscriptionHistoryRecord",{
                      SubscriptionID:encodeURIComponent(btoa(SubscriptionID))
                    });
            }
              },
               

            onHome: function () {

                this.CommonLogoutFunction();
            },
      CID_onPressSendInvoice: async function () {

    var that = this;

    sap.m.MessageBox.confirm(
        "Are you sure you want to send this invoice to the vendor?",
        {
            title: "Confirm Invoice Email",
            actions: [
                sap.m.MessageBox.Action.OK,
                sap.m.MessageBox.Action.CANCEL
            ],
            styleClass: "myUnifiedBtn",


            onClose: async function (oAction) {

                if (oAction !== sap.m.MessageBox.Action.OK) {
                    return;
                }

                try {

                    var data = that.getView().getModel("InvoiceTotalModel").getData();
                    var Invoicedata = that.getView().getModel("SelectedCustomerModel").getData();
                    var CompanyDetailsdata = that.getView().getModel("CompanyDetailsModel").getData();

                    that.flag = false;

                    var sBase64 = await that.CID_onPressGeneratePdf();

                    that.flag = true;

                    var payload = {
                        UserName: Invoicedata.UserName,
                        UserID: that.nUserID,
                        EmailID: Invoicedata.EmailID,
                        PackageName: that.Particulars,
                        InvoiceNo: data.InvoiceNo,
                        SubscriptionID: data.SubscriptionID,
                        StartDate: that.StartDate,
                        EndDate: that.EndDate,
                        Amount: data.GrandTotal,
                        PropertyMobileNo: CompanyDetailsdata[0].mobileNo,
                        PropertyEmail: CompanyDetailsdata[0].carrerEmail,

                        pdfAttachment: {
                            fileName: "Invoice.pdf",
                            mimeType: "application/pdf",
                            content: sBase64
                        }
                    };
                    that.getBusyDialog()

                    await that.ajaxCreateWithJQuery(
                        "SubscriptionInvoiceEmail",
                        payload
                    );
                    that.closeBusyDialog()
                    sap.m.MessageBox.success("Invoice sent successfully!",{
                           styleClass: "myUnifiedBtn"
                    });

                } catch (error) {

                    that.flag = true;
                    this.closeBusyDialog()
                    sap.m.MessageBox.error("Failed to send invoice. Please try again.");

                    console.error(error);
                }
            }
        }
    );
}
        }
    );
});
