sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "../utils/validation",
    "../model/formatter",
    "sap/m/MessageToast"
], function (
    BaseController,
    JSONModel,
    utils,
    Formatter,
    MessageToast
) {
    "use strict";

    return BaseController.extend("sap.ui.com.project1.controller.Damage_Details", {
        Formatter: Formatter,
        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteDamageDetails").attachMatched(this._onRouteMatched, this);
        },

        onAfterRendering: function () {
            const oBookingComboBox = this.byId("HD_id_BookingID1");

            if (oBookingComboBox) {
                oBookingComboBox.setFilterFunction(function (sTerm, oItem) {
                    const sQuery = String(sTerm || "").trim().toLowerCase();
                    const sCustomerName = String(oItem.getText() || "").toLowerCase();
                    const sBookingID = String(oItem.getAdditionalText() || "").toLowerCase();

                    return sCustomerName.includes(sQuery) || sBookingID.includes(sQuery);
                });
            }
        },

        _onRouteMatched: async function (oEvent) {
            try {
                const { sPath } = oEvent.getParameter("arguments");
                const sDashboardPrefix = "DamageDashboard:";
                this._bFromDamageDashboard = sPath.startsWith(sDashboardPrefix);
                const sDashboardPath = this._bFromDamageDashboard ? sPath.slice(sDashboardPrefix.length) : "";
                const aDashboardParts = sDashboardPath.split(":");
                this._sDamageDashboardFrom = this._bFromDamageDashboard
                    ? decodeURIComponent(aDashboardParts[0] || "TilePage")
                    : "";
                const sEncodedDamageID = this._bFromDamageDashboard
                    ? aDashboardParts.slice(1).join(":")
                    : sPath;

                this.getBusyDialog();
                var LoginFUnction = await this.commonLoginFunction("ManageFacility");
                if (!LoginFUnction) return;

                this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
                const sDamageID = decodeURIComponent(sEncodedDamageID);

                this._ViewDatePickersReadOnly(["HD_id_DamageDate1"], this.getView());

                this.decodedPath = sDamageID;

                var oDamageModel = new JSONModel({
                    BookingID: "",
                    CustomerName: "",
                    RoomNo: "",
                    BedTypeName: "",
                    BranchCode: "",
                    ItemName: "",
                    Description: "",
                    Cost: "",
                    ActualCost: "",
                    RecoverCost: "",
                    Date: Formatter.formatDate(new Date()),
                    Status: "Damage Raised",
                    DamageID: "",
                    Currency: "",
                    CustomerEmail: "",
                    Type: "",
                    UserID: "",
                    DueAmount: "",
                    Items: []
                });

                this.getView().setModel(oDamageModel, "DamageModel");

                var loginModel = this.getOwnerComponent().getModel("LoginModel");

                var oVisibleModel = new JSONModel({
                    visible: false
                });

                this.getView().setModel(oVisibleModel, "VisibleModel");

                this.BranchCode = loginModel.getProperty("/BranchCode");

                await this.readCustomerData();
                await this.OnSearch();

            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText);
            } finally {
                this.closeBusyDialog();
            }
        },


        OnSearch: async function () {
            try {

                const filter = {
                    DamageID: this.decodedPath
                };

                if (this.decodedPath !== "Damage") {

                    const oData = await this.ajaxReadWithJQuery("HM_DamageItem", filter);

                    var oFCIAerData = Array.isArray(oData.data) ? oData.data : [oData.data];

                    var Damage = oFCIAerData[0].HM_Damage[0];
                    var Items = oFCIAerData[0].HM_DamageItem;
                    var fnFormatAmount = this._formatAmountToTwoDecimals.bind(this);

                    var aItemsWithIndex = Items.map(function (item, index) {
                        return {
                            IndexNo: index + 1,
                            Type: item.Type,
                            ItemName: item.ItemName,
                            Description: item.Description,
                            Cost: fnFormatAmount(item.Cost),
                            TotalCost: fnFormatAmount(item.TotalCost),
                            RecoverCost: fnFormatAmount(item.RecoverCost),
                            Quantity: item.Quantity,
                            ItemId: item.ItemID
                        };
                    });

                    var DamageModel = {
                        DamageID: Damage.DamageID,
                        BookingID: Damage.BookingID,
                        CustomerName: Damage.CustomerName,
                        RoomNo: Damage.RoomNo,
                        BedTypeName: Damage.BedTypeName,
                        BranchCode: Damage.BranchCode,
                        Date: Formatter.formatDate(new Date(Damage.InvoiceDate)),
                        Status: Damage.Status,
                        Currency: Damage.Currency,
                        CustomerEmail: Damage.CustomerEmail,
                        UserID: Damage.UserID,
                        RecoverCost: Damage.RecoverCost,
                        TotalCost: Damage.TotalCost,
                        ReturnDamageAmount: Damage.ReturnDamageAmount,
                        Items: aItemsWithIndex
                    };

                    this.getView().setModel(new JSONModel(DamageModel), "DamageModel");

                }

                if (this.decodedPath === "Damage") {

                    this.getView().getModel("VisibleModel").setProperty("/visible", true);
                    this.getView().byId("HD_id_BookingID1").setEditable(true);

                } else if (
                    this.getView().getModel("DamageModel").getProperty("/Status") === "Damage Claimed"
                ) {

                    this.getView().byId("idEditButton").setVisible(false);
                    this.getView().byId("HD_id_BookingID1").setEditable(false);
                    this.getView().byId("HD_id_DamageDate1").setEditable(false);

                } else {

                    this.getView().getModel("VisibleModel").setProperty("/visible", false);
                    this.getView().byId("HD_id_BookingID1").setEditable(false);
                }

            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText);
            }
        },

        DM_onPressEdit: function () {
            this.getView().getModel("VisibleModel").setProperty("/visible", true);
            if (this.decodedPath === "Damage") {
                this.getView().byId("HD_id_BookingID1").setEditable(true);

            } else {
                this.getView().byId("HD_id_BookingID1").setEditable(false);

            }
        },
        DM_onPressDelete: async function () {

            var that = this;

            var oTable = this.byId("CID_id_TableInvoiceItem1");

            var oModel = this.getView().getModel("DamageModel");

            var aItems = oModel.getProperty("/Items") || [];

            var aSelectedItems = oTable.getSelectedItems();

            if (aSelectedItems.length === 0) {

                sap.m.MessageToast.show(
                    this.getView().getModel("i18n").getResourceBundle().getText("selectLeastOne")
                );

                return;
            }

            var aIndexes = aSelectedItems.map(function (oItem) {

                var sPath =
                    oItem
                        .getBindingContext("DamageModel")
                        .getPath();

                return parseInt(
                    sPath.split("/")[2]
                );

            });


            var hasSavedItem = aSelectedItems.some(function (oItem) {

                return !!oItem
                    .getBindingContext("DamageModel")
                    .getObject()
                    .ItemId;

            });

            // ============================================================
            // DELETE FUNCTION
            // ============================================================

            var fnDelete = async function () {

                try {

                    if (hasSavedItem) {
                        that.getBusyDialog();
                    }

                    for (let oItem of aSelectedItems) {

                        let oData =
                            oItem
                                .getBindingContext("DamageModel")
                                .getObject();

                        if (oData.ItemId) {

                            await that.ajaxDeleteWithJQuery(
                                "HM_DamageItem",
                                {
                                    filters: {
                                        ItemID: oData.ItemId
                                    }
                                }
                            );
                        }
                    }

                    // ----------------------------------------------------
                    // REMOVE ITEMS FROM LOCAL MODEL
                    // ----------------------------------------------------

                    aIndexes.sort(function (a, b) {
                        return b - a;
                    });


                    aIndexes.forEach(function (index) {

                        aItems.splice(index, 1);

                    });


                    // ----------------------------------------------------
                    // UPDATE INDEX NUMBER
                    // ----------------------------------------------------

                    aItems.forEach(function (item, i) {

                        item.IndexNo = i + 1;

                    });


                    // ----------------------------------------------------
                    // RECALCULATE TOTAL COST
                    // ----------------------------------------------------

                    var totalCost = aItems.reduce(
                        function (sum, item) {

                            return sum +
                                (parseFloat(item.Cost) || 0);

                        },
                        0
                    );


                    oModel.setProperty(
                        "/Items",
                        aItems
                    );

                    oModel.setProperty(
                        "/TotalCost",
                        totalCost.toFixed(2)
                    );


                    // ----------------------------------------------------
                    // RECALCULATE DUE AMOUNT
                    // ----------------------------------------------------

                    var dueAmount =
                        parseFloat(
                            oModel.getProperty("/TotalCost")
                        ) -
                        parseFloat(
                            oModel.getProperty("/ReturnDamageAmount") || 0
                        );


                    oModel.setProperty(
                        "/DueAmount",
                        dueAmount.toFixed(2)
                    );
                    if (hasSavedItem) {
                        that.closeBusyDialog();
                    }


                    sap.m.MessageToast.show(
                        that.getView().getModel("i18n").getResourceBundle().getText("selectedItemS")
                    );


                } catch (err) {

                    if (hasSavedItem) {
                        that.closeBusyDialog();
                    }

                    console.error(err);

                    sap.m.MessageToast.show(
                        that.getView().getModel("i18n").getResourceBundle().getText("errorWhileDeleting")
                    );
                }
            };


            // ============================================================
            // CONFIRMATION ONLY FOR SAVED ITEMS
            // ============================================================

            if (hasSavedItem) {

                sap.m.MessageBox.confirm(
                    this.getView().getModel("i18n").getResourceBundle().getText("sureDeleteSelected_66c8"),
                    {
                        title: this.getView().getModel("i18n").getResourceBundle().getText("msgBoxConfirm"),

                        styleClass: "myUnifiedBtn",

                        onClose: function (sAction) {

                            if (sAction === "OK") {

                                fnDelete();

                            }

                        }
                    }
                );

            } else {
                fnDelete();
            }
        },

        onNavBack: function () {
            const oViewModel = this.getView().getModel("VisibleModel");
            const fnNavigateBack = () => {
                if (this._bFromDamageDashboard) {
                    this.getRouter().navTo("RouteDamageDashboard", {
                        from: this._sDamageDashboardFrom || "TilePage"
                    }, true);
                } else {
                    this.getRouter().navTo("RouteDamage", { sPath: "DamageDetails" });
                }
            };

            if (!oViewModel?.getProperty("/visible")) {
                fnNavigateBack();
                return;
            }

            this.showConfirmationDialog(
                this.i18nModel.getText("ConfirmActionTitle"),
                this.i18nModel.getText("backConfirmation"),
                () => {
                    oViewModel.setProperty("/Edit", false);
                    oViewModel.setProperty("/save", false);
                    fnNavigateBack();
                }
            );
        },

        onHome: function () {
            this.CommonLogoutFunction();
        },
        DM_onPressAddDamageItems: function () {
            var oModel = this.getView().getModel("DamageModel");
            var aItems = oModel.getProperty("/Items");

            aItems.push({
                IndexNo: aItems.length + 1,
                _isNew: true,
                Type: "",
                ItemName: "",
                Description: "",
                ActualCost: "",
                RecoverCost: "",
                Total: ""
            });

            oModel.setProperty("/Items", aItems);
            var table = this.byId("CID_id_TableInvoiceItem1");
            table.removeSelections();
        },

      onQuantityInputLiveChange: function (oEvent) {
    var oInput = oEvent.getSource();
    var sValue = oEvent.getParameter("value");

    // Allow only numbers and decimal
    sValue = sValue.replace(/[^0-9.]/g, "");
    oInput.setValue(sValue);

    this._calculateTotalCost(oInput);
},

onTotalInputLiveChange: function (oEvent) {
    var oInput = oEvent.getSource();
    var sValue = oEvent.getParameter("value");

    // Allow only numbers and decimal
    sValue = sValue.replace(/[^0-9.]/g, "");
    oInput.setValue(sValue);

    this._calculateTotalCost(oInput);
},

        _formatAmountToTwoDecimals: function (vValue) {
            if (vValue === null || vValue === undefined || String(vValue).trim() === "") {
                return "";
            }

            var fValue = Number(vValue);
            return isNaN(fValue) ? "" : fValue.toFixed(2);
        },

        onAmountInputChange: function (oEvent) {
            var oInput = oEvent.getSource();
            var sFormattedValue = this._formatAmountToTwoDecimals(oInput.getValue());
            var oContext = oInput.getBindingContext("DamageModel");
            var oValueBinding = oInput.getBinding("value");

            oInput.setValue(sFormattedValue);

            if (oContext && oValueBinding) {
                oContext.getModel().setProperty(
                    oContext.getPath() + "/" + oValueBinding.getPath(),
                    sFormattedValue
                );
            }

            if (oValueBinding && oValueBinding.getPath() === "Cost") {
                this._calculateTotalCost(oInput);
            }
        },

_calculateTotalCost: function (oInput) {
    var oContext = oInput.getBindingContext("DamageModel");

    if (!oContext) {
        return;
    }

    var oData = oContext.getObject();

    var fQuantity = parseFloat(oData.Quantity) || 0;
    var fCost = parseFloat(oData.Cost) || 0;

    var fTotalCost = fQuantity * fCost;

    // Update TotalCost in model
    oContext.getModel().setProperty(
        oContext.getPath() + "/TotalCost",
        fTotalCost.toFixed(2)
    );
      var oContext = oInput.getBindingContext("DamageModel");
            var oModel = this.getView().getModel("DamageModel");


            var aItems = oModel.getProperty("/Items") || [];
            var totalCost = 0;

            aItems.forEach(function (item) {
                totalCost += parseFloat(item.TotalCost) || 0;
            });

            oModel.setProperty("/Cost", totalCost.toFixed(2));
},
        onRecoverCostLiveChange: function (oEvent) {

            var oInput = oEvent.getSource();
            var sValue = oEvent.getParameter("value");

            // Allow only numbers and decimal
            sValue = sValue.replace(/[^0-9.]/g, "");

            // Prevent multiple decimal points
            var aParts = sValue.split(".");
            if (aParts.length > 2) {
                sValue = aParts[0] + "." + aParts.slice(1).join("");
            }

            var oContext =
                oInput.getBindingContext("DamageModel");

            var oModel =
                this.getView().getModel("DamageModel");

            var sPath = oContext.getPath();

            // Get Cost of current row
            var fCost =
                parseFloat(
                    oModel.getProperty(sPath + "/TotalCost")
                ) || 0;

            var fRecoverCost =
                parseFloat(sValue) || 0;


            // ============================================================
            // RECOVER COST VALIDATION
            // ============================================================

            if (fRecoverCost > fCost) {

                oInput.setValueState("Error");

                oInput.setValueStateText(
                    this.getView().getModel("i18n").getResourceBundle().getText("recoverAmountCannot")
                );

                MessageToast.show(
                    this.getView().getModel("i18n").getResourceBundle().getText("recoverAmountCannot")
                );

                // Clear invalid value
                oInput.setValue("");

                oModel.setProperty(
                    sPath + "/RecoverCost",
                    ""
                );

                return;

            } else {

                oInput.setValueState("None");

            }


            // ============================================================
            // SET RECOVER COST
            // ============================================================

            oInput.setValue(sValue);

            oModel.setProperty(
                sPath + "/RecoverCost",
                sValue
            );


            // ============================================================
            // CALCULATE TOTAL RECOVER COST
            // ============================================================

            var aItems =
                oModel.getProperty("/Items") || [];

            var totalRecoverCost = 0;

            aItems.forEach(function (item) {

                totalRecoverCost +=
                    parseFloat(item.RecoverCost) || 0;

            });


            oModel.setProperty(
                "/RecoverCost",
                totalRecoverCost.toFixed(2)
            );


            // ============================================================
            // CALCULATE DUE AMOUNT
            // ============================================================

            var dueAmount =
                (parseFloat(
                    oModel.getProperty("/TotalCost")
                ) || 0) -
                (parseFloat(
                    oModel.getProperty("/ReturnDamageAmount")
                ) || 0);

            oModel.setProperty(
                "/DueAmount",
                dueAmount.toFixed(2)
            );
        },
      

        DM_onPressSubmit: async function () {

            if (this._bDamageSaveInProgress) {
                return;
            }

            var oModel = this.getView().getModel("DamageModel");
            var oData = oModel.getData();
            var bIsCreate = this.decodedPath === "Damage" && !oData.DamageID;
            var sDamageID = oData.DamageID || (bIsCreate ? "" : this.decodedPath);

            // An existing record must never fall back to a create request.
            if (!bIsCreate && !sDamageID) {
                sap.m.MessageToast.show(this.i18nModel.getText("errorWhileUpdating_ab30"));
                return;
            }

            if (bIsCreate) {
                if (
                    !utils._LCstrictValidationComboBox(this.getView().byId("HD_id_BookingID1"), "ID") ||
                    !utils._LCvalidateMandatoryField(this.getView().byId("HD_id_DamageDate1"), "ID")
                ) {
                    sap.m.MessageToast.show(
                        this.i18nModel.getText(
                            "pleaseFillallRequiredFieldsCorrectlybeforeSaving"
                        )
                    );
                    return;
                }
            }
            if (oData.Items.length === 0) {
                sap.m.MessageBox.error(this.getView().getModel("i18n").getResourceBundle().getText("addLeastOne"),
                    {
                        styleClass: "myUnifiedBtn"
                    }
                );
                return;
            }
            var oDamageTable = this.byId("CID_id_TableInvoiceItem1");
            var aRecoverCostInputs = oDamageTable
                ? oDamageTable.getItems()
                : [];

            for (var j = 0; j < aRecoverCostInputs.length; j++) {

                var oRow = aRecoverCostInputs[j];

                // Get all Input controls from the row
                var aCells = oRow.getCells();

                for (var k = 0; k < aCells.length; k++) {

                    var oCell = aCells[k];

                    if (
                        oCell instanceof sap.m.Input &&
                        oCell.getBinding("value") &&
                        oCell.getBinding("value").getPath() === "RecoverCost"
                    ) {

                        if (oCell.getValueState() === sap.ui.core.ValueState.Error) {

                            sap.m.MessageBox.error(
                                this.getView().getModel("i18n").getResourceBundle().getText("rowRecoverAmount", [j + 1]),
                                {
                                    styleClass: "myUnifiedBtn"
                                }
                            );

                            return;
                        }
                    }
                }
            }
            var aItems = oData.Items || [];

            for (var i = 0; i < aItems.length; i++) {
                var item = aItems[i];
                var aMissingFields = [];

                if (!item.ItemName) {
                    aMissingFields.push("Item Name");
                }

                if (!item.Type) {
                    aMissingFields.push("Type");
                }

                if (item.Quantity === "" || item.Quantity === null || item.Quantity === undefined) {
                    aMissingFields.push("Quantity");
                }

                if (item.Cost === "" || item.Cost === null || item.Cost === undefined) {
                    aMissingFields.push("Actual Cost");
                }
                if (item.RecoverCost === "" || item.RecoverCost === null || item.RecoverCost === undefined) {
                    aMissingFields.push("Recover Cost");
                }

                // If any field missing → show one message and stop
                if (aMissingFields.length > 0) {
                    sap.m.MessageBox.error(
                        this.getView().getModel("i18n").getResourceBundle().getText("rowFillRequired", [i + 1, aMissingFields.join(", ")]),
                        {
                            styleClass: "myUnifiedBtn"
                        }
                    );
                    return;
                }
            }

            if (!bIsCreate && aItems.some(item => !item.ItemId && !item._isNew)) {
                sap.m.MessageToast.show(this.i18nModel.getText("errorWhileUpdating_ab30"));
                return;
            }

            var Payload = {
                data: {
                    BookingID: oData.BookingID,
                    UserID: oData.UserID,
                    CustomerName: oData.CustomerName,
                    CustomerEmail: oData.CustomerEmail,
                    InvoiceDate: oData.Date.split('/').reverse().join('-'),
                    RoomNo: oData.RoomNo,
                    Currency: oData.Currency,
                    Status: "Damage Raised",
                    BedTypeName: oData.BedTypeName,
                    TotalCost: oData.Cost || oData.TotalCost,
                    RecoverCost: oData.RecoverCost,
                    BranchCode: oData.BranchCode
                },
                Items: oData.Items.map(item => {
                    return {
                        Type: item.Type,
                        ItemName: item.ItemName,
                        Description: item.Description,
                        Cost: item.Cost,
                        TotalCost:(item.TotalCost || 0).toString(),
                        RecoverCost: item.RecoverCost,
                        Quantity: item.Quantity
                    };
                })
            };

            this._bDamageSaveInProgress = true;
            this.getBusyDialog();

            try {
                if (!bIsCreate) {
                    Payload.filters = {
                        DamageID: sDamageID
                    };
                    Payload.Items = aItems.map(item => {
                        return {
                            data: {
                                DamageID: sDamageID,
                                Type: item.Type,
                                ItemName: item.ItemName,
                                Description: item.Description,
                                Cost: item.Cost,
                                TotalCost: (item.TotalCost || 0).toString(),
                                RecoverCost: item.RecoverCost,
                                Quantity: item.Quantity
                            },
                            filters: item._isNew && !item.ItemId
                                ? { flag: "create" }
                                : { ItemID: item.ItemId }
                        };
                    });

                    await this.ajaxUpdateWithJQuery("HM_Damage", Payload);
                } else {
                    var Data = await this.ajaxCreateWithJQuery("HM_Damage", Payload);
                    sDamageID = (Data && (Data.DamageID || Data.InvoiceNo)) || "";
                }

                this.decodedPath = sDamageID;
                oModel.setProperty("/DamageID", sDamageID);

                // Persisted rows must not be inserted again if the refresh fails.
                aItems.forEach(item => {
                    item._isNew = false;
                });

                this.getView().getModel("VisibleModel").setProperty("/visible", false);
                this.getView().byId("HD_id_BookingID1").setEditable(false);

                if (sDamageID) {
                    await this.OnSearch();
                }

                if (!bIsCreate) {
                    sap.m.MessageToast.show(this.i18nModel.getText("damageUpdated"));
                } else {
                    sap.m.MessageBox.confirm(
                        this.i18nModel.getText("damageCreated"),
                        {
                            title: this.i18nModel.getText("confirmation_8552"),
                            actions: [
                                sap.m.MessageBox.Action.OK,
                                this.i18nModel.getText("generatepdf")
                            ],
                            styleClass: "myUnifiedBtn",
                            onClose: async (oAction) => {
                                if (oAction === sap.m.MessageBox.Action.OK) {
                                    this.getOwnerComponent()
                                        .getRouter()
                                        .navTo("RouteDamage", {
                                            sPath: "DamageDetails"
                                        });
                                } else {
                                    this.DM_onPressGeneratePDF();
                                }
                            }
                        }
                    );
                }
            } catch (err) {
                sap.m.MessageToast.show(this.i18nModel.getText(
                    bIsCreate ? "errorWhileSaving" : "errorWhileUpdating_ab30"
                ));
                console.error(err);
            } finally {
                this._bDamageSaveInProgress = false;
                this.closeBusyDialog();
            }
        },

        readCustomerData: async function () {

            try {

                var filter = {
                    BranchCode: this.BranchCode
                };

                const oData = await this.ajaxReadWithJQuery(
                    "HM_BookingCustomerReadCall",
                    filter
                );

                var aData = Array.isArray(oData.commentData)
                    ? oData.commentData
                    : [oData.commentData];

                const aFilteredData = aData.filter(
                    item => item.Status === "Assigned" || item.Status === "Completed"
                );

                this.getView().setModel(
                    new sap.ui.model.json.JSONModel(aFilteredData),
                    "CustomerModel"
                );

            } catch (err) {
                MessageToast.show(err.message || err.responseText);
            }
        },

        onChangeAddCustomer: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            this.SelectKey = oEvent.getSource().getSelectedKey();
            const allData = this.getView().getModel("CustomerModel").getData();

            const SelectedData = allData.find(item => item.BookingID === this.SelectKey);
            if (!SelectedData) return;

            var oDamageModel = this.getView().getModel("DamageModel");
            oDamageModel.setProperty("/BookingID", SelectedData.BookingID);
            oDamageModel.setProperty("/CustomerName", SelectedData.CustomerName);
            oDamageModel.setProperty("/RoomNo", SelectedData.RoomNo);
            oDamageModel.setProperty("/BedTypeName", SelectedData.BedType);
            oDamageModel.setProperty("/BranchCode", SelectedData.BranchCode);
            oDamageModel.setProperty("/CustomerEmail", SelectedData.CustomerEmail);
            oDamageModel.setProperty("/Currency", SelectedData.Currency);
            oDamageModel.setProperty("/UserID", SelectedData.UserID)
        },

        DM_onPressGeneratePDF: async function () {
            try {
                this.getBusyDialog()
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF("portrait", "mm", "a4");

                const oModel = this.getView().getModel("DamageModel").getData();
                const aItems = oModel.Items || [];

                let filter = {
                    BranchID: [oModel.BranchCode]
                };

                const oCompanyDetailsModel = await this.ajaxReadWithJQuery("HM_Branch", filter);
                var companyImage = oCompanyDetailsModel?.data[0].Photo1 || "";
                var branchName = (oCompanyDetailsModel?.data[0].Name || "").toUpperCase();

                const margin = 15;
                const pageWidth = doc.internal.pageSize.getWidth();
                const pageHeight = doc.internal.pageSize.getHeight();

                let currentY = 20;

                doc.setFont("times", "bold");
                doc.setFontSize(16);

                // ================= HEADER =================

                const documentTitle =
                    oModel.Status === "Damage Claimed"
                        ? "DAMAGE RECEIPT"
                        : "DAMAGE NOTICE";

                // Keep some space for the right-side title
                const titleWidth = doc.getTextWidth(documentTitle);
                const branchMaxWidth = pageWidth - (margin * 2) - titleWidth - 10;

                // Branch name wrapping
            let branchNameLines = [];

if (branchName && branchName.trim() !== "") {

    branchNameLines = doc.splitTextToSize(
        branchName,
        branchMaxWidth
    );

    doc.text(
        branchNameLines,
        margin,
        currentY,
        {
            align: "left",
            lineHeightFactor: 1.2
        }
    );
}

// Right side title
doc.text(
    documentTitle,
    pageWidth - margin,
    currentY,
    {
        align: "right"
    }
);

// ================= LOGO =================

// Calculate logo position AFTER branch name
let logoY = currentY + (branchNameLines.length * 6) + 3;

if (companyImage && companyImage.trim() !== "") {

    const imgData = "data:image/png;base64," + companyImage;

    doc.addImage(
        imgData,
        "PNG",
        margin,
        logoY,
        35,
        30
    );
}

                // ================= NEXT CONTENT =================

                // Logo bottom + margin
                currentY = logoY + 15;
                // ================= DAMAGE META (RIGHT SIDE TABLE STYLE) =================
                const detailsStartY = currentY;
                const rowHeight = 7;
                const columnWidths = [45, 35]; // label width + value width

                // Right side alignment calculation
                const rightAlignX = pageWidth - margin - columnWidths[0] - columnWidths[1];

                doc.setFontSize(11);
                doc.setFont("times", "bold");

                const damageDetails = [
                    ...(oModel.DamageID
                        ? [{
                            label: "Damage No :",
                            value: oModel.DamageID
                        }]
                        : []),

                    {
                        label: "Date :",
                        value: oModel.Date || "N/A"
                    },
                    {
                        label: "Room No :",
                        value: oModel.RoomNo || "N/A"
                    }
                ];

                // Print right-aligned structured block
                currentY = detailsStartY;

                damageDetails.forEach(row => {

                    // Label (right aligned inside first column)
                    doc.text(
                        row.label,
                        rightAlignX + columnWidths[0] - doc.getTextWidth(row.label),
                        currentY + 5
                    );

                    // Value (left aligned inside second column)
                    doc.setFont("times", "normal");
                    doc.text(
                        String(row.value),
                        rightAlignX + columnWidths[0] + 5,
                        currentY + 5
                    );

                    // Reset bold for next label
                    doc.setFont("times", "bold");

                    currentY += rowHeight;
                });

                currentY += 8; // spacing after block

                doc.setFont("times", "bold").setFontSize(11);
                doc.text("To,", margin, currentY);
                currentY += 6;

                doc.setFont("times", "normal").setFontSize(12);
                doc.text(`Name : ${oModel.CustomerName}`, margin, currentY);
                currentY += 6;

                // doc.text(`Customer ID : ${oModel.BookingID}`, margin, currentY);
                // currentY += 6;

                doc.text(`Email : ${oModel.CustomerEmail}`, margin, currentY);
                currentY += 10;


                const body = aItems.map((item, index) => [
                    index + 1,
                    item.ItemName,
                    item.Description || "-",
                    item.Type,
                    item.Quantity,
                    Formatter.fromatNumber(item.Cost),
                    Formatter.fromatNumber(item.TotalCost),
                    Formatter.fromatNumber(item.RecoverCost)
                ]);

                doc.autoTable({
                    startY: currentY,
                    head: [['Sl.No', 'Item Name', 'Description', 'Type', 'Quantity', 'Actual Cost','Total Cost','Recover Cost']],
                    body: body,
                    theme: "grid",
                    headStyles: {
                        fillColor: [20, 170, 183]
                    },
                    styles: {
                        font: "times",
                        fontSize: 10,
                        cellPadding: 3,
                        lineWidth: 0.5,
                        lineColor: [30, 30, 30],
                        halign: "center"
                    },
                    columnStyles: {
                        1: {
                            halign: "left"
                        },
                        2: {
                            halign: "left"
                        },
                        3: {
                            halign: "center"
                        },
                        4: {
                            halign: "center"
                        },
                        5: {
                            halign: "right"
                        },
                        6: {
                            halign: "right"
                        }
                    }
                });

                currentY = doc.lastAutoTable.finalY + 8;

                // ================= SUMMARY =================
                const totalAmount = parseFloat(oModel.RecoverCost || 0);
                const summary = [];

                if (totalAmount > 0) {
                    summary.push([
                        `Sub-Total (${oModel.Currency}) :`,
                        totalAmount.toFixed(2)
                    ]);
                }

                const totalRowIndex = summary.length;

                summary.push([
                    `Total (${oModel.Currency}) :`,
                    totalAmount.toFixed(2)
                ]);

                doc.autoTable({
                    startY: currentY,
                    body: summary,
                    theme: "plain",
                    styles: {
                        font: "times",
                        fontSize: 10,
                        halign: "right",
                        cellPadding: 2,
                        overflow: "ellipsize"
                    },
                    columnStyles: {
                        0: {
                            halign: "right",
                            cellWidth: 60
                        },
                        1: {
                            halign: "right",
                            cellWidth: 40
                        }
                    },
                    margin: {
                        left: 95
                    },
                    didParseCell: function (data) {
                        if (data.row.index === totalRowIndex) {
                            data.cell.styles.lineWidth = {
                                top: 0.5,
                                right: 0,
                                bottom: 0,
                                left: 0
                            };

                            data.cell.styles.lineColor = [0, 0, 0];
                            data.cell.styles.fontStyle = "bold";
                        }
                    }
                });

                currentY = doc.lastAutoTable.finalY + 8;
                const finalAmount = oModel.Status === "Damage Raised" ? totalAmount : totalAmount;
                const amountInWords = await this.convertNumberToWords(finalAmount, "INR");

                doc.setFont("times", "bold");
                doc.text("Amount in Words :", margin, currentY);
                currentY += 6;

                doc.setFont("times", "normal");
                const lines = doc.splitTextToSize(amountInWords, pageWidth - 2 * margin);
                doc.text(lines, margin, currentY);

                this.addFooter(doc, oCompanyDetailsModel, pageWidth, pageHeight);


                doc.save(`${oModel.CustomerName}-${oModel.DamageID}-Damage.pdf`);

            } catch (error) {
                sap.m.MessageToast.show(error.message);
            } finally {
                this.closeBusyDialog()
            }
        },

        addFooter: function (doc, oCompanyDetailsModel, pageWidth, pageHeight) {
            const footerHeight = 18;
            const footerYPosition = pageHeight - footerHeight;
            const footerWidth = pageWidth;

            const company = oCompanyDetailsModel.data[0];

            // Grey footer background
            doc.setFillColor(128, 128, 128);
            doc.rect(0, footerYPosition, footerWidth, footerHeight, 'F');

            doc.setFont("helvetica", "normal");
            doc.setTextColor(255, 255, 255); // White text

            const textYPosition = footerYPosition + 5;
            const lineHeight = 5;
            let currentYPosition = textYPosition;

            // Jurisdiction line
            if (company && company.City) {
                doc.setFontSize(8);
                doc.text(`SUBJECT TO ${company.City.toUpperCase()} JURISDICTION`, footerWidth / 2, currentYPosition, {
                    align: 'center'
                });
                currentYPosition += lineHeight;
            }

            // GSTIN
            if (company && company.GSTIN) {
                doc.setFontSize(10);
                doc.text(`GSTIN : ${company.GSTIN}`, footerWidth - 5, currentYPosition, {
                    align: 'right'
                });
            }

            if (company && company.Address) {
                doc.setFontSize(10);

                // Combine address + mobile at the end
                let fullAddress = company.Address;
                if (company.Contact) {
                    fullAddress += `, Mobile No : ${company.STD}-${company.Contact}`;
                }

                // Wrap text to fit footer width
                const addressLines = doc.splitTextToSize(fullAddress, footerWidth - 100);
                let currentYPosition = textYPosition + 5;

                // Render each line
                addressLines.forEach((line) => {
                    doc.text(line, 5, currentYPosition);
                    currentYPosition += lineHeight;
                });
            }
        },
    });
});
