sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox"
], function (BaseController, JSONModel, MessageToast, MessageBox) {
    "use strict";

    const STATUS_STATES = {
        Subscribed: "Success",
        Upgraded: "Information",
        Downgraded: "Error",
        "Free Trial": "Warning",
        Success: "Success",
        Pending: "Warning",
        Failed: "Error"
    };

    return BaseController.extend("sap.ui.com.project1.controller.SubscriptionHistoryRecord", {
        onInit: function () {
            this.setModel(new JSONModel({
                SubscriptionID: "",
                Name: "",
                Email: "",
                LatestPackage: "",
                SelectedInvNo: "",
                SelectedUserID: "",
                items: [],
                count: 0
            }), "subscriptionHistoryRecord");
            this.getOwnerComponent().getRouter().getRoute("RouteSubscriptionHistoryRecord").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function (oEvent) {
            try {
                this.getBusyDialog();
                if (!(await this.commonLoginFunction("Booking"))) {
                    return;
                }

                const sSubscriptionId = atob(decodeURIComponent(
                    (oEvent.getParameter("arguments") || {}).SubscriptionID || ""
                )).trim();
                const sRole = String(this.getModel("LoginModel").getProperty("/Role") || "").trim();
                const bIsSuperAdmin = sRole === "SuperAdmin";
                const sLoginEmail = String(this.getModel("LoginModel").getProperty("/EmailID") || "").trim();

                const oModel = this.getModel("subscriptionHistoryRecord");
                oModel.setProperty("/SubscriptionID", sSubscriptionId);
                oModel.setProperty("/Name", "");
                oModel.setProperty("/Email", "");

                if (!sSubscriptionId || (!bIsSuperAdmin && !sLoginEmail)) {
                    this._setRows([]);
                    return;
                }

                const aRows = await this._fetchJoinedRows(bIsSuperAdmin ? "" : sLoginEmail, sSubscriptionId);

                const oVendorRow = (aRows || []).find(function (oRow) {
                    return String(oRow.VendorName || "").trim() || String(oRow.VendorEmail || oRow.EmailID || "").trim();
                });

                if (oVendorRow) {
                    oModel.setProperty("/Name", String(oVendorRow.VendorName || oVendorRow.Name || "").trim());
                    oModel.setProperty("/Email", String(oVendorRow.VendorEmail || oVendorRow.EmailID || "").trim());
                }

                this._setRows(aRows);
            } catch (err) {
                MessageToast.show(err.message || err.responseText || this._text("subscriptionHistoryLoadFailed"));
                this._setRows([]);
            } finally {
                this.closeBusyDialog();
            }
        },

        _fetchJoinedRows: async function (sEmail, sSubscriptionId) {
            const oFilter = sEmail ? { VendorEmail: sEmail } : {};
            const oHistoryResponse = await this.ajaxReadWithJQuery("SubscriptionHistory", oFilter, false);

            if (oHistoryResponse?.success === false || oHistoryResponse?.error) {
                throw new Error(this._text("subscriptionHistoryLoadFailed"));
            }

            const aHistory = this._extractRows(oHistoryResponse);

            const aPaymentIds = Array.from(
                new Set(
                    (aHistory || []).map(function (oRow) {
                        return this._paymentKey(oRow);
                    }.bind(this)).filter(Boolean)
                )
            );

            const aPaymentResponses = await Promise.all(
                aPaymentIds.map(function (sPaymentId) {
                    return this.ajaxReadWithJQuery("SubscriptionPayment", {
                        PaymentID: sPaymentId
                    }, false);
                }.bind(this))
            );

            const aPayments = aPaymentResponses.reduce(function (aAcc, oResp) {
                return aAcc.concat(this._extractRows(oResp));
            }.bind(this), []);

            return this._joinRows(aPayments, aHistory, sEmail, sSubscriptionId);
        },

        _joinRows: function (aPayments, aHistory, sEmail, sSubscriptionId) {
            const sEmailKey = String(sEmail || "").trim().toLowerCase();
            const oPaymentByPaymentId = new Map();

            (aPayments || []).forEach(function (oRow) {
                const sPaymentId = this._paymentKey(oRow);
                if (!sPaymentId) {
                    return;
                }
                const oExisting = oPaymentByPaymentId.get(sPaymentId);
                if (!oExisting || this._toTimestamp(oRow.PaymentDate || oRow.DateTime) > this._toTimestamp(oExisting.PaymentDate || oExisting.DateTime)) {
                    oPaymentByPaymentId.set(sPaymentId, oRow);
                }
            }, this);

            const aMerged = [];

            (aHistory || []).forEach(function (oHistoryRow) {
                const sPaymentId = this._paymentKey(oHistoryRow);

                const sSubId = String(oHistoryRow.SubscriptionID || "").trim();
                if (sSubscriptionId && sSubId !== sSubscriptionId) {
                    return;
                }

                const sRowEmail = String(
                    oHistoryRow.VendorEmail || oHistoryRow.EmailID || ""
                ).trim().toLowerCase();
                if (sEmailKey && sRowEmail && sRowEmail !== sEmailKey) {
                    return;
                }

                const oPayment = sPaymentId ? oPaymentByPaymentId.get(sPaymentId) : null;

                const sDateTime =
                    oHistoryRow.DateTime ||
                    (oPayment && (oPayment.DateTime || oPayment.PaymentDate || oPayment.CreatedDate || oPayment.CreatedAt)) ||
                    "";
                const sPackageName =
                    oHistoryRow.PackageName ||
                    (oPayment && oPayment.PackageName) ||
                    "";
                const sComment =
                    oHistoryRow.Comment ||
                    (oPayment && oPayment.Comment) ||
                    "";
                const sStatus =
                    oHistoryRow.Status ||
                    (oPayment && (oPayment.SubscriptionStatus || oPayment.PaymentStatus)) ||
                    "";

                const sPaymentMethod = (oPayment && oPayment.PaymentMethod) || "";
                const sPaymentGateway = (oPayment && oPayment.PaymentGateway) || "";
                const sPaymentStatus = (oPayment && oPayment.PaymentStatus) || "";
                const sPaymentDate = this.Formatter.formatDateTime((oPayment && oPayment.PaymentDate) || "");

                aMerged.push({
                    ...(oPayment || {}),
                    ...oHistoryRow,
                    PaymentID: sPaymentId || (oPayment && oPayment.PaymentID) || "",
                    PackageName: sPackageName,
                    DateTime: sDateTime,
                    Comment: sComment,
                    Status: sStatus,
                    PaymentInfo: [sPaymentMethod, sPaymentGateway, sPaymentStatus, sPaymentDate].filter(Boolean).join(" / "),
                    DateTimeSort: this._toTimestamp(sDateTime)
                });
            }, this);

            return aMerged.sort(function (a, b) {
                return b.DateTimeSort - a.DateTimeSort;
            });
        },

        _paymentKey: function (oRow) {
            if (!oRow) {
                return "";
            }
            const sKey = oRow.PaymentID || oRow.PaymentId || oRow.paymentId || oRow.PAYMENTID || "";
            return String(sKey).trim();
        },

        _extractRows: function (oResponse) {
            if (Array.isArray(oResponse?.data)) {
                return oResponse.data;
            }
            return Array.isArray(oResponse) ? oResponse : [];
        },

        _normalizeRows: function (aRows) {
            const aSorted = (aRows || []).slice().sort(function (a, b) {
                return this._toTimestamp(b.DateTime) - this._toTimestamp(a.DateTime);
            }.bind(this));

            return aSorted.map(function (oRow, iIndex) {
                return {
                    ...oRow,
                    DateTimeSort: this._toTimestamp(oRow.DateTime),
                    SlNo: iIndex + 1,
                    IsSelected: false
                };
            }.bind(this));
        },

        _toTimestamp: function (vDateTime) {
            if (!vDateTime) {
                return 0;
            }
            const dDate = new Date(vDateTime);
            return isNaN(dDate.getTime()) ? 0 : dDate.getTime();
        },

        _setRows: function (aRows) {
            const aNormalized = this._normalizeRows(aRows);
            const oModel = this.getModel("subscriptionHistoryRecord");
            const oLatestWithPackage = aNormalized.find(function (oRow) {
                return !!oRow.PackageName;
            });
            const sLatestPackage = oLatestWithPackage ? oLatestWithPackage.PackageName : "";

            oModel.setSizeLimit(Math.max(100, aNormalized.length));
            oModel.setProperty("/LatestPackage", sLatestPackage);
            oModel.setProperty("/SelectedInvNo", "");
            oModel.setProperty("/SelectedUserID", "");
            oModel.setProperty("/items", aNormalized);
            oModel.setProperty("/count", aNormalized.length);
        },

        formatStatusState: function (sStatus) {
            return STATUS_STATES[sStatus] || "None";
        },

        _hasPayment: function (oRow) {
            return !!(oRow && (oRow.TransactionID || oRow.PaymentID));
        },

        formatPaymentLinkText: function (oRow) {
            return this._hasPayment(oRow) ? this._text("view") : this._text("noPayment");
        },

        formatPaymentLinkEnabled: function (oRow) {
            return this._hasPayment(oRow);
        },

        onSelectHistoryRow: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("subscriptionHistoryRecord");
            if (!oContext) {
                return;
            }
            var oRow = oContext.getObject() || {};
            if (!this._hasPayment(oRow)) {
                return;
            }

            var sPath = oContext.getPath();
            var oModel = this.getModel("subscriptionHistoryRecord");
            var aItems = oModel.getProperty("/items") || [];

            aItems.forEach(function (oItem, iIndex) {
                oModel.setProperty("/items/" + iIndex + "/IsSelected", "/items/" + iIndex === sPath);
            });

            oModel.setProperty("/SelectedInvNo", String(oRow.InvNo || "").trim());
            oModel.setProperty("/SelectedUserID", String(oRow.UserID || "").trim());
        },

        onGoToInvoice: function () {
            var oModel = this.getModel("subscriptionHistoryRecord");
            var sInvNo = String(oModel.getProperty("/SelectedInvNo") || "").trim();

            if (!sInvNo) {
                MessageToast.show(this._text("noPaymentInformationAvailable"));
                return;
            }

            var sSubscriptionId = String(oModel.getProperty("/SubscriptionID") || "").trim();
            var sUserID = String(oModel.getProperty("/SelectedUserID") || "").trim();

            this.getRouter().navTo("RouteSubscriptionInvoiceDetails", {
                sPath: encodeURIComponent(sInvNo),
                UserID: sUserID,
                from: "SubscriptionHistoryRecord"
            });
        },

        _text: function (sKey, aArgs) {
            return this.getModel("i18n").getResourceBundle().getText(sKey, aArgs);
        },

        onViewPaymentInfo: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("subscriptionHistoryRecord");
            if (!oContext) {
                return;
            }
            var oRow = oContext.getObject() || {};

            if (!oRow.TransactionID && !oRow.PaymentID) {
                MessageBox.alert(this._text("noPaymentInformationAvailable"), {
                    styleClass: "myUnifiedBtn"
                });
                return;
            }

            var aOrder = ["InvNo", "TransactionID", "Amount", "PaymentMethod", "PaymentGateway", "PaymentStatus", "PaymentDate", "TotalAmount"];
            var aFields = [];
            aOrder.forEach(function (sKey) {
                var vValue = oRow[sKey];
                if (sKey === "TotalAmount" && String(vValue || "").trim() === "0.00") {
                    return;
                }
                if (vValue !== undefined && vValue !== null && String(vValue).trim() !== "") {
                    var sDisplay = String(vValue);
                    if (/Date|date/.test(sKey)) {
                        sDisplay = this.Formatter.formatDateTime(vValue) || sDisplay;
                    }
                    var aLabelMap = {
                        InvNo: this._text("invNo"),
                        TransactionID: this._text("transactionIDCollectedBy"),
                        Amount: this._text("amount"),
                        PaymentMethod: this._text("paymentMethod"),
                        PaymentGateway: this._text("paymentGateway"),
                        PaymentStatus: this._text("paymentStatus"),
                        PaymentDate: this._text("paymentDate"),
                        TotalAmount: this._text("totalAmount")
                    };
                    var sLabel = aLabelMap[sKey] || sKey;
                    var oStatusState = "";
                    if (sKey === "PaymentStatus") {
                        var sStatusUpper = String(vValue || "").toLowerCase();
                        if (sStatusUpper === "success") {
                            oStatusState = "Success";
                        } else if (sStatusUpper === "refund") {
                            oStatusState = "Error";
                        }
                        aFields.push(new sap.m.Label({ text: sLabel, required: false }));
                        aFields.push(new sap.m.ObjectStatus({
                            text: sDisplay,
                            state: oStatusState || "None",
                            inverted: false
                        }));
                    } else {
                        aFields.push(new sap.m.Label({ text: sLabel, required: false }));
                        aFields.push(new sap.m.Text({ text: sDisplay }));
                    }
                }
            }, this);

            var oSimpleForm = new sap.ui.layout.form.SimpleForm({
                editable: false,
                layout: sap.ui.layout.form.SimpleFormLayout.ResponsiveGridLayout,
                labelSpanXL: 5,
                labelSpanL: 5,
                labelSpanM: 5,
                labelSpanS: 5,
                adjustLabelSpan: false,
                emptySpanXL: 0,
                emptySpanL: 0,
                emptySpanM: 0,
                emptySpanS: 0,
                columnsXL: 2,
                columnsL: 2,
                columnsM: 2,
                singleContainerFullSize: false,
                content: aFields
            });

            if (!this._oPaymentInfoDialog) {
                this._oPaymentInfoDialog = new sap.m.Dialog({
                    contentWidth: "31rem",
                    verticalScrolling: true,
                    draggable: true,
                    resizable: true,
                    customHeader: new sap.m.Bar({
                        contentMiddle: [
                            new sap.m.Title({
                                text: this._text("paymentInformation")
                            })
                        ]
                    }),
                    content: [oSimpleForm],
                    endButton: new sap.m.Button({
                        text: this._text("close"),
                        press: function () {
                            this._oPaymentInfoDialog.close();
                        }.bind(this)
                    }).addStyleClass("myUnifiedBtn")
                });
                this.getView().addDependent(this._oPaymentInfoDialog);
            } else {
                this._oPaymentInfoDialog.destroyContent();
                this._oPaymentInfoDialog.addContent(oSimpleForm);
            }

            this._oPaymentInfoDialog.open();
        },

        onNavBack: function () {
            this.getRouter().navTo("RouteSubscriptionHistoryDetails");
        },

        onHome: function () {
            this.CommonLogoutFunction();
        }
    });
});
