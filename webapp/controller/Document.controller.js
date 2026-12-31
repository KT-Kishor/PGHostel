sap.ui.define([
    "./BaseController",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "../utils/validation",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
], function (BaseController, MessageBox, MessageToast, JSONModel, utils, Filter, FilterOperator) {
    "use strict";

    return BaseController.extend("sap.ui.com.project1.controller.Document",
        {
            onInit: function () {
                this.getOwnerComponent().getRouter().getRoute("RouteUploadDocs").attachMatched(this._onRouteMatched, this);
                this.initializeLoginModel();

                var oLoginViewModel = new JSONModel({
                    showOTPField: false,
                    isOtpEntered: false,
                    canResendOTP: true,
                    otpTimer: 0,
                    otpButtonText: "Send OTP"
                });
                this.getView().setModel(oLoginViewModel, "LoginViewModel");
            },

            _onRouteMatched: async function (oEvent) {
                this.i18nModel = this.getView().getModel("i18n").getResourceBundle();

                let oArgs;
                if (oEvent && typeof oEvent.getParameter === "function") {
                    oArgs = oEvent.getParameter("arguments") || {};
                    this._pendingDocumentArgs = oArgs;
                } else if (this._pendingDocumentArgs) {
                    oArgs = this._pendingDocumentArgs;
                } else {
                    return;
                }

                const sEncodedCustomerID = oArgs.EncodedCustomerID;
                const sMemberID = oArgs.MemberID;
                const sDecodedCustomerID = this._decodeRoutePart(sEncodedCustomerID);
                this.DecodedBookingID = this._decodeRoutePart(sEncodedCustomerID);

                const sDecodedMemberID = this._decodeRoutePart(sMemberID);

                if (!sDecodedCustomerID || !sDecodedMemberID) {
                    return this._goToNotFound();
                }

                this._decodedCustomerID = sDecodedCustomerID;
                this._decodedMemberID = sDecodedMemberID;

                try {
                    await this.onSearch(this._decodedMemberID);
                } catch (e) {
                    return this._goToNotFound();
                }

                const oData = this.getView().getModel("BookingView")?.getData() || {};
                const aMembers = oData.Members || [];
                const oOwnerMember = aMembers.find(function (oMember) {
                    return oMember && oMember.UserID;
                }) || {};
                this.sUserID = oOwnerMember.UserID || "";

                if (!this.sUserID) {
                    return this._goToNotFound();
                }

                const bAllUpdated = aMembers.length > 0 && aMembers.every(member =>
                    member.Documents &&
                    member.Documents.length > 0 &&
                    member.Documents.every(doc => doc.Status === "Updated")
                );

                if (bAllUpdated) {
                    return this._goToNotFound();
                }

                try {
                    const oResp = await this.ajaxReadWithJQuery("HM_LoginReadCall", {
                        UserID: this.sUserID
                    });
                    const oUser = oResp?.data?.[0] || {};
                    this._oDocumentUser = oUser;
                    this._sDocumentEmail = oUser.EmailID || oUser.Email || oOwnerMember.EmailID || oOwnerMember.Email || "";
                } catch (e) {
                    this._sDocumentEmail = oOwnerMember.EmailID || oOwnerMember.Email || "";
                }

                // HM_MemberDoc does not include contact fields; merge them from
                // HM_Memberonly (and the login record for the Self member) so the
                // members table and edit dialog show STDCode/MobileNo/Address.
                try {
                    await this._enrichMembersWithContact();
                } catch (eContact) {
                    // Non-fatal: the dialog can still open without contact details.
                }

                if (!this._isDocumentAccessAllowed()) {
                    this._bPendingDocumentRoute = true;
                    this.getView().addStyleClass("blur-background");

                    MessageBox.information(
                        "Please verify with OTP to access document upload.",
                        {
                            title: "Verification Required",
                            styleClass: "myUnifiedBtn",
                            actions: [MessageBox.Action.OK],
                            emphasizedAction: MessageBox.Action.OK,
                            onClose: function () {
                                this._openOtpDialog();
                            }.bind(this)
                        }
                    );
                    return;
                }

                this._openMemberDialog();

            },
            _goToNotFound: function () {
                this.getOwnerComponent().getRouter().navTo("NotFound", {}, true);
            },

            _decodeRoutePart: function (sValue) {
                if (!sValue) {
                    return "";
                }

                const sEncoded = decodeURIComponent(sValue);
                const base64Regex = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
                if (!base64Regex.test(sEncoded)) {
                    return "";
                }

                try {
                    const sDecoded = atob(sEncoded);
                    return btoa(sDecoded) === sEncoded ? sDecoded : "";
                } catch (e) {
                    return "";
                }
            },

            _openMemberDialog: function () {
                if (!this._oMemberDialog) {
                    this._oMemberDialog = sap.ui.xmlfragment(
                        this.getView().getId(),
                        "sap.ui.com.project1.fragment.MailDocumentUpload",
                        this
                    );

                    this.getView().addDependent(this._oMemberDialog);
                }

                this._oMemberDialog.open();
            },

            _openOtpDialog: function () {
                if (!this._oLoginAlertDialog) {
                    this._oLoginAlertDialog = sap.ui.xmlfragment(
                        this.createId("LoginAlertDialog"),
                        "sap.ui.com.project1.fragment.AdminDetailsSignin",
                        this
                    );
                    this.getView().addDependent(this._oLoginAlertDialog);
                }

                this._oLoginAlertDialog.open();
            },

            _isDocumentAccessAllowed: function () {
                if (!this.sUserID) {
                    return false;
                }

                var bLoggedIn = localStorage.getItem("isLoggedIn") === "true";
                var sLoggedInUserID = this._getLoggedInUserID();
                return bLoggedIn && sLoggedInUserID === this.sUserID;
            },

            _getLoggedInUserID: function () {
                try {
                    var sEncoded = localStorage.getItem("_aB39X");
                    if (!sEncoded) {
                        return "";
                    }
                    return atob(sEncoded) || "";
                } catch (e) {
                    return "";
                }
            },

            _applyVerifiedUserLogin: async function (user) {
                this.initializeLoginModel();

                localStorage.removeItem("isLoggedIn");
                localStorage.removeItem("_x9A1p");
                localStorage.removeItem("_k7LmQ");
                localStorage.removeItem("_aB39X");
                localStorage.removeItem("_mN72P");

                await new Promise(function (resolve) {
                    setTimeout(resolve, 300);
                });

                localStorage.setItem("isLoggedIn", "true");
                localStorage.setItem("_x9A1p", user._x9A1p || "");
                localStorage.setItem("_k7LmQ", user._k7LmQ || "");
                localStorage.setItem("_aB39X", btoa(user.UserID || ""));
                localStorage.setItem("_mN72P", btoa(user.UserName || user.CustomerName || user.VendorName || ""));

                var oUIModel = this.getOwnerComponent().getModel("UIModel");
                if (oUIModel) {
                    oUIModel.setProperty("/isLoggedIn", true);
                }

                var oLoginModel = this.getOwnerComponent().getModel("LoginModel") || new JSONModel({});
                this.getOwnerComponent().setModel(oLoginModel, "LoginModel");
                sap.ui.getCore().setModel(oLoginModel, "LoginModel");
                oLoginModel.setData(Object.assign({}, oLoginModel.getData() || {}, {
                    isLoggedIn: true,
                    EmployeeID: user.UserID || "",
                    UserID: user.UserID || "",
                    Salutation: user.Salutation || "",
                    EmployeeName: user.UserName || user.CustomerName || user.VendorName || "",
                    UserName: user.UserName || user.CustomerName || user.VendorName || "",
                    EmailID: user.EmailID || user.Email || "",
                    Role: user.Role || "",
                    BranchCode: user.BranchCode || "",
                    STDCode: user.STDCode || "",
                    MobileNo: user.MobileNo || user.Mobile || "",
                    Gender: user.Gender || "",
                    Country: user.Country || "",
                    State: user.State || "",
                    City: user.City || "",
                    Address: user.Address || ""
                }));
            },

            onFileUpload: async function (oEvent) {
                const oModel = this.getView().getModel("BookingView");
                const oUploader = sap.ui.getCore().byId("AD_id_FileUploader");
                const oDocumentTypeCombo = sap.ui.getCore().byId("AD_id_DocumentType");

                const file = oEvent.getParameter("files")?.[0];
                if (!file) return;

                const sDocType = oModel.getProperty("/NewMemberDraft/Documents/0/DocumentType");
                if (!sDocType) {
                    sap.m.MessageToast.show("Please select document type first");
                    if (oUploader) oUploader.clear();
                    return;
                }

                const sFileName = file.name || "";
                const sExt = sFileName.includes(".") ? sFileName.split(".").pop().toLowerCase() : "";
                const bAllowedExt = ["jpg", "jpeg", "png", "webp", "pdf"].includes(sExt);
                if (!bAllowedExt) {
                    sap.m.MessageToast.show("Only PDF, JPG, JPEG, PNG, WEBP allowed");
                    if (oUploader) oUploader.clear();
                    return;
                }

                const sTempId = this._addBusyProcessingRow();
                this._showBusyOnUploader(true);

                let processedFile = file;
                const MAX_SIZE_KB = 400;
                const iMaxSizeBytes = MAX_SIZE_KB * 1024;
                const isImage = ["jpg", "jpeg", "png", "webp"].includes(sExt);

                try {
                    if (file.size > iMaxSizeBytes && isImage) {
                        if (typeof imageCompression === "undefined") {
                            throw new Error("Compression library missing");
                        }
                        this.getBusyDialog();
                        const options = {
                            maxSizeMB: (MAX_SIZE_KB - 10) / 1024,
                            maxWidthOrHeight: 1920,
                            useWebWorker: true,
                            initialQuality: 0.95
                        };
                        processedFile = await imageCompression(file, options);
                        this.closeBusyDialog();

                        if (processedFile.size > iMaxSizeBytes) {
                            sap.m.MessageToast.show(file.name + " could not be compressed below 400 KB.");
                            this._removeProcessingRow(sTempId);
                            return;
                        }
                    } else if (file.size > iMaxSizeBytes && !isImage) {
                        sap.m.MessageToast.show(file.name + " exceeds the 400 KB size limit.");
                        if (oUploader) oUploader.clear();
                        this._removeProcessingRow(sTempId);
                        return;
                    }

                    const base64 = await new Promise(function (resolve, reject) {
                        const reader = new FileReader();
                        reader.onload = function () { resolve(reader.result.split(",")[1]); };
                        reader.onerror = reject;
                        reader.readAsDataURL(processedFile);
                    });

                    let sNewName = sDocType.toLowerCase().replace(/[^a-z0-9]/g, "_");
                    sNewName += "." + sExt;

                    this._removeProcessingRow(sTempId);

                    oModel.setProperty("/NewMemberDraft/Documents/0/FileName", sNewName);
                    oModel.setProperty("/NewMemberDraft/Documents/0/FileType", processedFile.type || "");
                    oModel.setProperty("/NewMemberDraft/Documents/0/File", base64);
                    if (oDocumentTypeCombo) {
                        oDocumentTypeCombo.setValueState("None");
                    }
                    oModel.refresh(true);

                } catch (err) {
                    this.closeBusyDialog();
                    this._removeProcessingRow(sTempId);
                    console.error(err);
                    sap.m.MessageBox.error(err.message || "Compression failed. Please try a smaller file.");
                } finally {
                    if (oUploader) oUploader.clear();
                    this._showBusyOnUploader(false);
                    oModel.setProperty("/NewMemberDraft/Documents/0/ProcessingActive", false);
                }
            },

            _addBusyProcessingRow: function () {
                const oModel = this.getView().getModel("BookingView");
                const sTempId = "__processing__" + Date.now();
                oModel.setProperty("/NewMemberDraft/Documents/0/FileName", "Compressing...");
                oModel.setProperty("/NewMemberDraft/Documents/0/FileType", "");
                oModel.setProperty("/NewMemberDraft/Documents/0/File", "");
                oModel.setProperty("/NewMemberDraft/Documents/0/ProcessingActive", true);
                oModel.setProperty("/NewMemberDraft/Documents/0/tempId", sTempId);
                oModel.refresh(true);
                return sTempId;
            },

            _removeProcessingRow: function (sTempId) {
                const oModel = this.getView().getModel("BookingView");
                const sCurrentTempId = oModel.getProperty("/NewMemberDraft/Documents/0/tempId");
                if (sCurrentTempId === sTempId) {
                    oModel.setProperty("/NewMemberDraft/Documents/0/FileName", "");
                    oModel.setProperty("/NewMemberDraft/Documents/0/FileType", "");
                    oModel.setProperty("/NewMemberDraft/Documents/0/File", "");
                    oModel.setProperty("/NewMemberDraft/Documents/0/tempId", "");
                }
            },

            _showBusyOnUploader: function (bBusy) {
                const oUploader = sap.ui.getCore().byId("AD_id_FileUploader");
                if (oUploader) {
                    oUploader.setBusy(bBusy);
                }
            },

            onEditMemberFromDialog: function (oEvent) {

                if (!this.MM_Dialog) {

                    var oView = this.getView();

                    this.MM_Dialog = sap.ui.xmlfragment(
                        "sap.ui.com.project1.fragment.Memberadd",
                        this
                    );

                    oView.addDependent(this.MM_Dialog);
                }


                this._mode === "UPDATE"

                var oContext = oEvent.getSource().getBindingContext("BookingView");

                var oData = oContext.getObject();

                // Store selected row path
                this._sEditPath = oContext.getPath();

                // Deep Copy
                var oCopyData = JSON.parse(JSON.stringify(oData));

                // Ensure Documents array exists
                if (!oCopyData.Documents || !oCopyData.Documents.length) {

                    oCopyData.Documents = [{
                        DocumentID: "",
                        DocumentType: "",
                        FileName: "",
                        FileType: "",
                        File: ""
                    }];
                }

                var oRelationCombo = sap.ui.getCore().byId("AD_id_MemberRelationCombo");
                if (oCopyData.Relation === "Self") {
                    oRelationCombo.setValue("Self");
                }

                // Format DOB
                oCopyData.DateOfBirth = oCopyData.DateOfBirth ? oCopyData.DateOfBirth.split("-").reverse().join("/") : "";

                // For the Self member, fall back to the login record for contact
                // fields when the member row does not carry them.
                if (this._isSelfMemberRelation(oCopyData)) {
                    var oLoginUser = this._oDocumentUser || {};
                    var oLoginModel = this.getView().getModel("LoginModel") ||
                        this.getOwnerComponent().getModel("LoginModel") || {};
                    var oLoginData = oLoginModel.getData ? (oLoginModel.getData() || {}) : {};
                    oCopyData.STDCode = oCopyData.STDCode || oLoginUser.STDCode || oLoginData.STDCode || "";
                    oCopyData.MobileNo = oCopyData.MobileNo || oLoginUser.MobileNo || oLoginUser.Mobile || oLoginData.MobileNo || "";
                    oCopyData.Address = oCopyData.Address || oLoginUser.Address || oLoginData.Address || "";
                }

                // Set Draft Data
                this.getView().getModel("BookingView").setProperty("/NewMemberDraft", oCopyData);

                // ================= SET CONTROL VALUES =================

                sap.ui.getCore().byId("AD_id_DocumentType").setSelectedKey(oCopyData.Documents[0].DocumentType || "").setValueState("None");
                sap.ui.getCore().byId("AD_id_FileUploader").setValue(oCopyData.Documents[0].FileName || "").setValueState("None");
                sap.ui.getCore().byId("AD_id_MemberDOB").setValue(oCopyData.DateOfBirth || "").setValueState("None");
                sap.ui.getCore().byId("AD_id_MemberGenderCombo").setSelectedKey(oCopyData.Gender || "").setValueState("None");
                sap.ui.getCore().byId("AD_id_MemberRelationCombo").setSelectedKey(oCopyData.Relation || "").setValueState("None");
                sap.ui.getCore().byId("AD_id_MemberName").setValue(oCopyData.Name || "").setValueState("None");
                sap.ui.getCore().byId("AD_idSelect").setSelectedKey(oCopyData.Salutation || "").setValueState("None");
                sap.ui.getCore().byId("AD_id_STDCode").setValue(oCopyData.STDCode || "").setSelectedKey(oCopyData.STDCode || "").setValueState("None");
                sap.ui.getCore().byId("AD_id_MobileNo")
                    .setMaxLength(String(oCopyData.STDCode || "").trim() === "+91" ? 10 : 18)
                    .setValue(String(oCopyData.MobileNo || "").replace(/\D/g, ""))
                    .setValueState("None");
                sap.ui.getCore().byId("AD_id_Address").setValue(oCopyData.Address || "").setValueState("None");

                sap.ui.getCore().byId("AD_id_UploadDocumentLabel").setRequired(true);
                this.MM_Dialog.open();
            },
            onSaveNewMember: function () {

                var oMember = this.getView().getModel("BookingView").getProperty("/NewMemberDraft");

                var oSalutation = this._getMemberDialogControl("AD_idSelect");
                var oMemberName = this._getMemberDialogControl("AD_id_MemberName");
                var oMemberDOB = this._getMemberDialogControl("AD_id_MemberDOB");
                var oMemberGender = this._getMemberDialogControl("AD_id_MemberGenderCombo");
                var oMemberRelation = this._getMemberDialogControl("AD_id_MemberRelationCombo");
                var oDocumentTypeCombo = this._getMemberDialogControl("AD_id_DocumentType");
                var oDocument = oMember.Documents && oMember.Documents[0] ? oMember.Documents[0] : {};
                var sDocumentTypeValue = String(
                    oDocumentTypeCombo.getSelectedKey() ||
                    oDocumentTypeCombo.getValue() ||
                    oDocument.DocumentType ||
                    ""
                ).trim();

                if (utils._LCstrictValidationComboBox(oSalutation, "ID") &&
                    utils._LCvalidateMandatoryField(oMemberName, "ID") &&
                    utils._LCvalidateDate(oMemberDOB, "ID") &&
                    utils._LCstrictValidationComboBox(oMemberGender, "ID") &&
                    (oMember.Relation === "Self" ||
                        utils._LCstrictValidationComboBox(oMemberRelation, "ID")
                    )
                         && utils._LCstrictValidationComboBox(oDocumentTypeCombo, "ID")
                    && this._validateMemberContactFields()
                ) {
                    var oSTDControl = this._getMemberDialogControl("AD_id_STDCode");
                    var oMobileControl = this._getMemberDialogControl("AD_id_MobileNo");
                    var oAddressControl = this._getMemberDialogControl("AD_id_Address");
                    var sSTDCode = String((oSTDControl && (oSTDControl.getSelectedKey() || oSTDControl.getValue())) || "").trim();
                    var sMobileNo = String((oMobileControl && oMobileControl.getValue()) || "").replace(/\D/g, "");
                    var sAddress = String((oAddressControl && oAddressControl.getValue()) || "").trim();

                    // ================= DOCUMENT VALIDATION =================

                    if (sDocumentTypeValue && !utils._LCstrictValidationComboBox(oDocumentTypeCombo, "ID")) {
                        sap.m.MessageToast.show(this.i18nModel.getText("fillMandatoryFields"));
                        return;
                    }

                    if (sDocumentTypeValue && !String(oDocument.File || "").trim()) {
                        oDocumentTypeCombo.setValueState("Error");
                        oDocumentTypeCombo.setValueStateText("Please upload the selected document");

                        var oFileUploader = this._getMemberDialogControl("AD_id_FileUploader");
                        if (oFileUploader) {
                            oFileUploader.setValueState("Error");
                            oFileUploader.setValueStateText("Please upload the selected document");
                        }

                        sap.m.MessageToast.show(
                            "Please upload the selected document or clear the document type."
                        );

                        return;
                    }

                    oDocumentTypeCombo.setValueState("None");
                    var oFileUploaderClear = this._getMemberDialogControl("AD_id_FileUploader");
                    if (oFileUploaderClear) {
                        oFileUploaderClear.setValueState("None");
                    }

                    // ================= MEMBER ID =================

                    if (this._mode === "CREATE") {

                        oMember.MemberID =
                            this._generateMemberID();
                    }

                    // ================= PAYLOAD =================

                    const oPayload = {
                        Members: [{
                            MemberID: oMember.MemberID || "",
                            Salutation: oMember.Salutation,
                            Name: oMember.Name,
                            Relation: oMember.Relation,
                            Gender: oMember.Gender,
                            UserID: oMember.UserID,
                            STDCode: sSTDCode,
                            MobileNo: sMobileNo,
                            Address: sAddress,
                            DateOfBirth: oMember.DateOfBirth ? oMember.DateOfBirth.split("/").reverse().join("-") : "",
                            Status: "Updated",
                            Documents: [{
                                DocumentID: oMember.Documents?.[0]?.DocumentID || "",
                                MemberID: oMember.MemberID || "",
                                UserID: oMember.UserID || "",
                                DocumentType: oMember.Documents?.[0]?.DocumentType || "",
                                FileName: oMember.Documents?.[0]?.FileName || "",
                                FileType: oMember.Documents?.[0]?.FileType || "",
                                File: oMember.Documents?.[0]?.File || ""
                            }]
                        }]
                    };

                    this._uploadNewMemberDocument(oPayload);

                } else {

                    sap.m.MessageToast.show(
                        this.i18nModel.getText(
                            "fillMandatoryFields"
                        )
                    );
                }
            },
            _uploadNewMemberDocument: function (oDoc) {


                const isCreate =
                    this._mode === "CREATE";

                const oModel = this.getView().getModel("BookingView");

                const oDraft = oModel.getProperty(
                    "/NewMemberDraft"
                );




                // ================= CREATE =================


                if (this._sEditPath) {

                    oModel.setProperty(
                        this._sEditPath,
                        oDraft
                    );
                }

                oModel.refresh(true);


                this.MM_Dialog.close();

                sap.m.MessageToast.show(
                    this.i18nModel.getText("documentAttachedSubmitToSave")
                );
            },
            onRemoveButtonPress: function () {

                const oModel = this.getView().getModel("BookingView");
                oModel.setProperty("/NewMemberDraft/Documents/0/FileName", "");
                oModel.setProperty("/NewMemberDraft/Documents/0/FileType", "");
                oModel.setProperty("/NewMemberDraft/Documents/0/File", "");
                oModel.setProperty("/NewMemberDraft/Documents/0/DocumentType", "");
                oModel.refresh(true);

                const oFileUploader = this._getMemberDialogControl("AD_id_FileUploader");
                const oDocumentTypeCombo = this._getMemberDialogControl("AD_id_DocumentType");

                if (oFileUploader) {
                    oFileUploader.clear();
                    oFileUploader.setValueState("None");
                }

                if (oDocumentTypeCombo) {
                    oDocumentTypeCombo.setValueState("None");
                }
            },


            onSearch: async function (_decodedMemberID) {
                this.getBusyDialog();
                try {
                    var item = await this.ajaxReadWithJQuery("HM_MemberDoc", {
                        MemberIDs: [_decodedMemberID || this._decodedMemberID].join(",").replace(/\s+/g, "")
                    });

                    var aMember = Array.isArray(item.data) ?
                        item.data : [item.data];

                    var oMemberModel = new sap.ui.model.json.JSONModel({
                        Members: aMember
                    });

                    this.getView().setModel(oMemberModel, "BookingView");
                    return aMember;
                } finally {
                    this.closeBusyDialog();
                }
            },

            _isSelfMemberRelation: function (oMember) {
                return String((oMember && oMember.Relation) || "").trim().toLowerCase() === "self";
            },

            /**
             * Reads the remaining members and login contact so that each row in
             * the document members table / edit dialog carries
             * STDCode, MobileNo and Address.
             */
            _enrichMembersWithContact: async function () {
                var oModel = this.getView().getModel("BookingView");
                var aMembers = (oModel && oModel.getProperty("/Members")) || [];
                if (!aMembers.length || !this.sUserID) {
                    return;
                }

                var aAllMembers = [];
                try {
                    var oResp = await this.ajaxReadWithJQuery("HM_Memberonly", {
                        UserID: this.sUserID
                    });
                    aAllMembers = Array.isArray(oResp?.data) ? oResp.data : (oResp?.data ? [oResp.data] : []);
                } catch (e) {
                    aAllMembers = [];
                }

                var oMemberById = {};
                aAllMembers.forEach(function (oMember) {
                    if (oMember && oMember.MemberID) {
                        oMemberById[String(oMember.MemberID).trim()] = oMember;
                    }
                });

                var oLoginUser = this._oDocumentUser || {};
                var oLoginModel = this.getView().getModel("LoginModel") ||
                    this.getOwnerComponent().getModel("LoginModel") || {};
                var oLoginData = oLoginModel.getData ? (oLoginModel.getData() || {}) : {};

                var aEnriched = aMembers.map(function (oMember) {
                    var oSource = oMemberById[String(oMember.MemberID || "").trim()] || {};
                    var bSelf = this._isSelfMemberRelation(oMember) || this._isSelfMemberRelation(oSource);
                    var sSTDCode = bSelf
                        ? (oLoginUser.STDCode || oLoginData.STDCode || oMember.STDCode || oSource.STDCode || "")
                        : (oMember.STDCode || oSource.STDCode || "");
                    var sMobileNo = bSelf
                        ? (oLoginUser.MobileNo || oLoginUser.Mobile || oLoginData.MobileNo || oMember.MobileNo || oSource.MobileNo || "")
                        : (oMember.MobileNo || oSource.MobileNo || "");
                    var sAddress = bSelf
                        ? (oLoginUser.Address || oLoginData.Address || oMember.Address || oSource.Address || "")
                        : (oMember.Address || oSource.Address || "");
                    return Object.assign({}, oMember, {
                        STDCode: sSTDCode,
                        MobileNo: sMobileNo,
                        Address: sAddress
                    });
                }.bind(this));

                oModel.setProperty("/Members", aEnriched);
                oModel.refresh(true);
            },

            BI_onButtonPress: function () {
                this.getOwnerComponent().getRouter().navTo("RouteHostel");
            },

            onFileSelected: function (oEvent) {
                const oFile = oEvent.getParameter("files")[0];
                if (!oFile) return;

                const sDocType = this.getView().getModel("Bookingmodel").getProperty("/DocumentType");
                if (!sDocType) {
                    sap.m.MessageToast.show("Please select Document Type first");
                    oEvent.getSource().clear();
                    return;
                }
                const MAX_SIZE = 2 * 1024 * 1024;
                if (oFile.size > MAX_SIZE) {
                    sap.m.MessageToast.show("File must be less than 2MB.Selected: " +
                        (oFile.size / 1024 / 1024).toFixed(2) + " MB"
                    );
                    oEvent.getSource().clear();
                    return;
                }
                const oModel = this.getView().getModel("UploaderData");
                let aFiles = oModel.getProperty("/attachments")

                if (aFiles.find(file => file.fileType === sDocType)) {
                    sap.m.MessageToast.show("This file type already added");
                    oEvent.getSource().clear();
                    return;
                }
                const oReader = new FileReader();
                oReader.onload = (oLoadEvent) => {
                    const oModel = this.getView().getModel("UploaderData");
                    let aFiles = oModel.getProperty("/attachments") || [];
                    const isDuplicate = aFiles.some(file => file.filename === oFile.name);
                    if (isDuplicate) {
                        sap.m.MessageToast.show("File already added");
                        return;
                    }
                    aFiles.push({
                        filename: oFile.name,
                        fileType: oFile.type,
                        size: oFile.size,
                        documentType: sDocType,
                        content: oLoadEvent.target.result.split(',')[1]
                    });
                    oModel.setProperty("/attachments", aFiles);
                    oEvent.getSource().clear();
                };
                oReader.readAsDataURL(oFile);
            },

            onpressSave: function () {
                const oModel = this.getView().getModel("UploaderData");
                const aFiles = oModel.getProperty("/attachments");

                if (!aFiles || aFiles.length === 0) {
                    sap.m.MessageToast.show("Please add at least one document");
                    return;
                }

                if (!this._decodedCustomerID) {
                    sap.m.MessageBox.error("Invalid Customer ID");
                    return;
                }

                aFiles.forEach(item => {
                    let Payload = {
                        data: {
                            CustomerID: this._decodedCustomerID, // ✅ dynamic
                            DocumentType: item.documentType,
                            FileName: item.filename,
                            FileType: item.fileType,
                            File: item.content
                        }
                    };

                    this.ajaxCreateWithJQuery("HM_CustomerDocument", Payload)
                        .catch(() => {
                            sap.m.MessageBox.error("Failed to save document");
                        });
                });

                sap.m.MessageBox.information("Document saved successfully", {
                    title: "Success",
                    actions: [sap.m.MessageBox.Action.OK],
                    emphasizedAction: sap.m.MessageBox.Action.OK,
                    styleClass: "myUnifiedBtn",
                    onClose: function (sAction) {
                        if (sAction === sap.m.MessageBox.Action.OK) {
                            this.getOwnerComponent().getRouter().navTo("RouteHostel");
                        }
                    }.bind(this)
                });
            },
            MS_viewimagetable: function (oEvent) {
                this.tableview = true
                this.MS_viewimage(oEvent)
            },
            MS_viewimagefragment: function (oEvent) {
                this.tableview = false
                this.MS_viewimage(oEvent)
            },

            MS_viewimage: function (oEvent) {
                let oDraft;
                if (this.tableview === true) {
                    oDraft = oEvent.getSource()
                        .getBindingContext("BookingView")
                        ?.getObject();
                } else {
                    oDraft = this.getView().getModel("BookingView").getProperty("/NewMemberDraft")
                }

                const oDocument = oDraft?.Documents?.[0];

                if (!oDocument?.File) {
                    sap.m.MessageToast.show("No document available");
                    return;
                }

                this._previewDocument({
                    File: oDocument.File || "",
                    Document: oDocument.File || "",
                    Attachment: oDocument.File || "",
                    FileType: oDocument.FileType || "",
                    MimeType: oDocument.FileType || "",
                    FileName: oDocument.FileName || "",
                    DocumentName: oDocument.FileName || ""
                });
            },

            _bufferToBase64: function (oFileBuffer) {
                if (!(oFileBuffer && typeof oFileBuffer === "object" && oFileBuffer.type === "Buffer" && Array.isArray(oFileBuffer.data))) {
                    return oFileBuffer || "";
                }

                try {
                    const aBytes = oFileBuffer.data;
                    const iChunkSize = 0x8000;
                    let sBinary = "";

                    for (let i = 0; i < aBytes.length; i += iChunkSize) {
                        const aChunk = aBytes.slice(i, i + iChunkSize);
                        sBinary += String.fromCharCode.apply(null, aChunk);
                    }

                    return btoa(sBinary);
                } catch (e) {
                    console.warn("[_bufferToBase64] Failed to convert Buffer to base64:", e);
                    return "";
                }
            },

            _previewDocument: async function (oDoc) {

                const oNormalizedDoc = {
                    File: this._bufferToBase64(oDoc?.File),
                    Document: this._bufferToBase64(oDoc?.Document),
                    Attachment: this._bufferToBase64(oDoc?.Attachment),
                    FileType: oDoc?.FileType || "",
                    MimeType: oDoc?.MimeType || "",
                    FileName: oDoc?.FileName || "",
                    DocumentName: oDoc?.DocumentName || ""
                };

                const sRawSource = String(
                    oNormalizedDoc?.File ||
                    oNormalizedDoc?.Document ||
                    oNormalizedDoc?.Attachment ||
                    ""
                ).trim();

                if (!sRawSource) {

                    sap.m.MessageToast.show(
                        "No document to preview."
                    );

                    return;
                }

                const aDataUrlParts =
                    /^data:([^;]+);base64,(.+)$/i.exec(
                        sRawSource
                    );

                const sRawBase64 = aDataUrlParts ?
                    aDataUrlParts[2] :
                    sRawSource;

                const normalizeBase64 = function (sValue) {

                    let sNormalized = String(sValue || "")
                        .replace(/\s/g, "")
                        .replace(/-/g, "+")
                        .replace(/_/g, "/");

                    const iRemainder =
                        sNormalized.length % 4;

                    if (iRemainder) {

                        sNormalized += "=".repeat(
                            4 - iRemainder
                        );
                    }

                    return sNormalized;
                };

                const autoDecodeBase64 = function (sValue) {

                    if (!sValue) {
                        return "";
                    }

                    // Normalize up front so URL-safe chars / missing padding
                    // don't make the first atob() throw.
                    let current = normalizeBase64(sValue);

                    for (let i = 0; i < 10; i++) {

                        // Already detected encoded file signatures
                        if (
                            current.startsWith("iVB") ||      // PNG
                            current.startsWith("/9j") ||      // JPG
                            current.startsWith("JVBER") ||    // PDF
                            current.startsWith("UklGR")       // WEBP
                        ) {
                            return current;
                        }

                        let decoded;

                        try {

                            decoded = atob(current);

                        } catch (e) {

                            // current is not valid base64. Return the last
                            // known-good value rather than propagating a
                            // corrupted/undecodable string into the data URL.
                            return current;
                        }

                        // RAW PDF bytes
                        if (decoded.startsWith("%PDF")) {
                            return btoa(decoded);
                        }

                        // RAW PNG bytes
                        if (
                            decoded.length > 4 &&
                            decoded.charCodeAt(0) === 137 &&
                            decoded.charCodeAt(1) === 80
                        ) {
                            return btoa(decoded);
                        }

                        // RAW JPEG bytes
                        if (
                            decoded.length > 3 &&
                            decoded.charCodeAt(0) === 255 &&
                            decoded.charCodeAt(1) === 216
                        ) {
                            return btoa(decoded);
                        }

                        // Only keep unwrapping if the decoded payload is
                        // itself another base64 string; otherwise stop and
                        // return the current (valid) base64 layer.
                        const next = normalizeBase64(decoded);

                        if (
                            next === current ||
                            !/^[A-Za-z0-9+/]+={0,2}$/.test(next)
                        ) {
                            return current;
                        }

                        current = next;
                    }

                    return current;
                };

                const sBase64 = normalizeBase64(
                    autoDecodeBase64(sRawBase64)
                );

                let sMimeType = String(
                    oDoc.FileType ||
                    oDoc.MimeType ||
                    ""
                ).toLowerCase().trim();

                if (!sMimeType && aDataUrlParts) {

                    sMimeType = String(
                        aDataUrlParts[1] || ""
                    ).toLowerCase();
                }

                // ================= MIME TYPE =================

                if (
                    sMimeType === "pdf" ||
                    sMimeType === ".pdf"
                ) {

                    sMimeType = "application/pdf";

                } else if (
                    sMimeType === "jpg" ||
                    sMimeType === "jpeg" ||
                    sMimeType === ".jpg" ||
                    sMimeType === ".jpeg"
                ) {

                    sMimeType = "image/jpeg";

                } else if (
                    sMimeType === "png" ||
                    sMimeType === ".png"
                ) {

                    sMimeType = "image/png";

                } else if (
                    sMimeType === "webp" ||
                    sMimeType === ".webp"
                ) {

                    sMimeType = "image/webp";
                }

                // ================= AUTO DETECT =================

                if (!sMimeType) {

                    if (sBase64.startsWith("iVB")) {

                        sMimeType = "image/png";

                    } else if (sBase64.startsWith("/9j")) {

                        sMimeType = "image/jpeg";

                    } else if (sBase64.startsWith("UklGR")) {

                        sMimeType = "image/webp";

                    } else if (sBase64.startsWith("JVBER")) {

                        sMimeType = "application/pdf";
                    }
                }


                this._sPreviewFileName = oDoc.FileName || "Document Preview";
                this._sPreviewMimeType = sMimeType;
                this._sPreviewBase64 = sBase64;
                if (this._oPreviewDialog) {
                    this._oPreviewDialog.destroy();
                    this._oPreviewDialog = null;
                }

                // Load Fragment
                if (!this._oPreviewDialog) {

                    this._oPreviewDialog =
                        await sap.ui.core.Fragment.load({

                            id: this.getView().getId(),

                            name: "sap.ui.com.project1.fragment.DocumentPreview",

                            controller: this
                        });

                    this.getView().addDependent(
                        this._oPreviewDialog
                    );
                }

                const oDialog =
                    sap.ui.core.Fragment.byId(
                        this.getView().getId(),
                        "previewDialog"
                    );

                const oImage =
                    sap.ui.core.Fragment.byId(
                        this.getView().getId(),
                        "previewImage"
                    );

                const oHtml =
                    sap.ui.core.Fragment.byId(
                        this.getView().getId(),
                        "previewHtml"
                    );


                oImage.setVisible(false);
                oHtml.setVisible(false);
                oHtml.setContent("");
                if (this._pdfBlobUrl) {

                    URL.revokeObjectURL(
                        this._pdfBlobUrl
                    );

                    this._pdfBlobUrl = null;
                }


                // ================= IMAGE PREVIEW =================



                if (sMimeType.indexOf("image/") === 0) {
                    const sImageSrc = `data:${sMimeType};base64,${sBase64}`;


                    // Create a temporary image to detect orientation and dimensions
                    const oImg = new Image();

                    oImg.onload = function () {

                        const viewportW = window.innerWidth * 0.8;
                        const viewportH = window.innerHeight * 0.8;

                        const imgRatio = oImg.width / oImg.height;

                        let finalWidth = viewportW;
                        let finalHeight = viewportW / imgRatio;

                        if (finalHeight > viewportH) {
                            finalHeight = viewportH;
                            finalWidth = viewportH * imgRatio;
                        }

                        const oHtml = new sap.ui.core.HTML({
                            sanitizeContent: false,
                            content: `
            <div class="preview-image-container">
                <img src="${sImageSrc}" />
            </div>
        `
                        });

                        this._oComplaintPreviewDialog = new sap.m.Dialog({
                            title: oDoc.FileName || "Document Preview",
                            contentWidth: finalWidth + "px",
                            contentHeight: finalHeight + "px",
                            draggable: true,
                            resizable: true,
                            contentPadding: "0rem",
                            horizontalScrolling: false,
                            verticalScrolling: false,
                            content: [oHtml],
                            beginButton: new sap.m.Button({
                                text: "Close",
                                press: () => this._oComplaintPreviewDialog.close()
                            }).addStyleClass("myUnifiedBtn"),
                            afterClose: () => {
                                this._oComplaintPreviewDialog.destroy();
                                this._oComplaintPreviewDialog = null;
                            }
                        });

                        this.getView().addDependent(this._oComplaintPreviewDialog);
                        this._oComplaintPreviewDialog.open();

                    }.bind(this);

                    oImg.src = sImageSrc;
                    return;
                }

                // ================= PDF PREVIEW =================


                if (sMimeType === "application/pdf") {
                    const byteCharacters = atob(sBase64);
                    const byteArrays = [];

                    for (let offset = 0; offset < byteCharacters.length; offset += 512) {
                        const slice = byteCharacters.slice(offset, offset + 512);
                        const byteNumbers = new Array(slice.length);
                        for (let i = 0; i < slice.length; i++) {
                            byteNumbers[i] = slice.charCodeAt(i);
                        }

                        byteArrays.push(new Uint8Array(byteNumbers));
                    }

                    const blob = new Blob(byteArrays, { type: "application/pdf" });
                    const sBlobUrl = URL.createObjectURL(blob);
                    this._pdfBlobUrl = sBlobUrl;

                    if (sap.ui.Device.system.phone) {
                        const oLink = document.createElement("a");
                        oLink.href = sBlobUrl;
                        oLink.download = sFileName;
                        document.body.appendChild(oLink);
                        oLink.click();
                        document.body.removeChild(oLink);

                        MessageToast.show("File downloaded successfully");
                        return;
                    }

                    const sIframe = `
                <div style="
                width:100%;
                height:100%;
                overflow:hidden;
                display:flex;
                ">

                <iframe
                src="${sBlobUrl}#toolbar=0&navpanes=0&scrollbar=0"

                style="
                border:none;
                width:100%;
                height:100%;
                display:block;
                overflow:hidden;
                "

                scrolling="auto"
                allowfullscreen>
                </iframe>

                </div>
                `;

                    oDialog.setContentWidth("85%");
                    oDialog.setContentHeight("90%");
                    oHtml.setContent(sIframe);
                    oDialog.setTitle(oDoc.FileName);
                    oHtml.setVisible(true);
                    oDialog.open();
                    return;
                }
                this.onDownloadPreview();
                sap.m.MessageToast.show(
                    "Unsupported document format."
                );
            },
            onCloseNewMemberDialog: function () {
                this.MM_Dialog.close();
            },
            onDownloadPreview: function () {

                if (!this._sPreviewBase64) {

                    MessageToast.show(
                        "No file available for download."
                    );

                    return;
                }

                let sDownloadUrl = "";

                // PDF
                if (this._sPreviewMimeType === "application/pdf") {
                    sDownloadUrl = this._pdfBlobUrl;
                }

                // IMAGE
                else if (this._sPreviewMimeType.startsWith("image/")) {
                    sDownloadUrl = `data:${this._sPreviewMimeType};base64,${this._sPreviewBase64}`;
                }

                if (!sDownloadUrl) {
                    MessageToast.show("Download not supported.");
                    return;
                }

                const oLink = document.createElement("a");
                oLink.href = sDownloadUrl;
                oLink.download = this._sPreviewFileName || "Document";
                document.body.appendChild(oLink);
                oLink.click();
                document.body.removeChild(oLink);
            },

            onClosePreview: function () {

                if (this._pdfBlobUrl) {

                    URL.revokeObjectURL(
                        this._pdfBlobUrl
                    );

                    this._pdfBlobUrl = null;
                }

                this._sPreviewBase64 = null;
                this._sPreviewMimeType = null;
                this._sPreviewFileName = null;

                if (this._oPreviewDialog) {
                    this._oPreviewDialog.close();
                    this._oPreviewDialog.destroy();
                    this._oPreviewDialog = null;
                }
            },
            onNewMemberSalutationChange: function (oEvent) {
                const oSalutation = oEvent.getSource();
                const sKey = oSalutation.getSelectedKey();
                const oGender = sap.ui.getCore().byId("AD_id_MemberGenderCombo");
                // Clear salutation error immediately
                oSalutation.setValueState("None");
                if (!oGender) return;
                // Reset gender first
                oGender.setSelectedKey("");
                oGender.setEnabled(true);
                // Auto-map gender
                if (sKey === "Mr.") {
                    oGender.setSelectedKey("Male");
                    oGender.setEnabled(false);
                } else if (sKey === "Ms." || sKey === "Mrs.") {
                    oGender.setSelectedKey("Female");
                    oGender.setEnabled(false);
                }
                // Dr. → manual gender selection

                // Strict validation (CONTROL, not event)
                utils._LCstrictValidationSelect(oSalutation);
            },
            onNewMemberNameChange: function (oEvent) {
                return utils._LCvalidateName(oEvent);
            },
            onNewMemberDOBChange: function (oEvent) {
                utils._LCvalidateDate(oEvent);
            },
            onNewMemberGenderChange: function (oEvent) {
                return utils._LCstrictValidationComboBox(oEvent);
            },
            onNewMemberRelationChange: function (oEvent) {
                return utils._LCstrictValidationComboBox(oEvent);
            },

            _getMemberSTDValue: function () {
                const oSTD = this._getMemberDialogControl("AD_id_STDCode");
                return String((oSTD && (oSTD.getSelectedKey() || oSTD.getValue())) || "").trim();
            },

            _syncMemberMobileMaxLength: function (sSTDCode) {
                const oMobile = this._getMemberDialogControl("AD_id_MobileNo");
                if (!oMobile) {
                    return 18;
                }
                const sSTD = String(sSTDCode !== undefined ? sSTDCode : this._getMemberSTDValue()).trim();
                const iMaxLength = sSTD === "+91" ? 10 : 18;
                oMobile.setMaxLength(iMaxLength);
                const sMobile = String(oMobile.getValue() || "").replace(/\D/g, "");
                if (sMobile.length > iMaxLength) {
                    oMobile.setValue(sMobile.slice(0, iMaxLength));
                }
                return iMaxLength;
            },

            _validateMemberContactFields: function () {
                const oSTD = this._getMemberDialogControl("AD_id_STDCode");
                const oMobile = this._getMemberDialogControl("AD_id_MobileNo");
                const oAddress = this._getMemberDialogControl("AD_id_Address");
                const oModel = this.getView().getModel("BookingView");
                const oDraft = oModel ? (oModel.getProperty("/NewMemberDraft") || {}) : {};
                const sSTD = this._getMemberSTDValue();
                const sMobile = String((oMobile && oMobile.getValue()) || "").replace(/\D/g, "");
                let bValid = true;

                if (String(oDraft.Relation || "").trim().toLowerCase() === "self") {
                    if (oSTD) oSTD.setValueState("None");
                    if (oMobile) oMobile.setValueState("None");
                    if (oAddress) oAddress.setValueState("None");
                    return true;
                }

                if (oSTD) {
                    if (sSTD && !/^\+[1-9][0-9]{0,8}$/.test(sSTD)) {
                        oSTD.setValueState("Error");
                        oSTD.setValueStateText(this.i18nModel.getText("STDPlusicon"));
                        bValid = false;
                    } else {
                        oSTD.setValueState("None");
                    }
                }

                if (oMobile) {
                    this._syncMemberMobileMaxLength(sSTD);
                    oMobile.setValue(sMobile);
                    if (!sSTD && !sMobile) {
                        oMobile.setValueState("None");
                    } else if (!sSTD && sMobile) {
                        if (oSTD) {
                            oSTD.setValueState("Error");
                            oSTD.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                        }
                        oMobile.setValueState("Error");
                        oMobile.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                        bValid = false;
                    } else if (sSTD && !sMobile) {
                        oMobile.setValueState("Error");
                        oMobile.setValueStateText(this.i18nModel.getText("enterContactNumber"));
                        bValid = false;
                    } else if (!/^\+[1-9][0-9]{0,8}$/.test(sSTD)) {
                        oMobile.setValueState("Error");
                        oMobile.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                        bValid = false;
                    } else {
                        const bMobileValid = utils._LCvalidateISDmobile(oMobile, sSTD);
                        oMobile.setValueStateText(this.i18nModel.getText(
                            sSTD === "+91" ? "MSmobileNoValueStateIN" : "MSmobileNoValueStateINT"
                        ));
                        if (!bMobileValid) {
                            oMobile.setValueState("Error");
                            bValid = false;
                        }
                    }
                }

                if (oAddress) {
                    oAddress.setValueState("None");
                }

                return bValid;
            },

            onMemberSTDChange: function (oEvent) {
                const oSTD = oEvent.getSource();
                const oMobile = this._getMemberDialogControl("AD_id_MobileNo");
                const sValue = String(oSTD.getSelectedKey() || oSTD.getValue() || "").trim().slice(0, 10);
                const bValidSTD = !sValue || /^\+[1-9][0-9]{0,8}$/.test(sValue);
                if (oSTD.getValue() !== sValue) {
                    oSTD.setValue(sValue);
                }
                const oModel = this.getView().getModel("BookingView");
                if (oModel) {
                    oModel.setProperty("/NewMemberDraft/STDCode", sValue);
                }

                if (!sValue) {
                    oSTD.setValueState("None");
                } else if (!bValidSTD) {
                    oSTD.setValueState("Error");
                    oSTD.setValueStateText(this.i18nModel.getText("STDPlusicon"));
                } else {
                    oSTD.setValueState("None");
                }

                if (oMobile) {
                    const bIndia = sValue === "+91";
                    this._syncMemberMobileMaxLength(sValue);
                    const sMobile = String(oMobile.getValue() || "").replace(/\D/g, "");
                    if (sMobile) {
                        oMobile.setValue(sMobile);
                        if (!sValue || !bValidSTD) {
                            oMobile.setValueState("Error");
                            oMobile.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                        } else if (!utils._LCvalidateISDmobile(oMobile, sValue)) {
                            oMobile.setValueStateText(this.i18nModel.getText(
                                bIndia ? "MSmobileNoValueStateIN" : "MSmobileNoValueStateINT"
                            ));
                            oMobile.setValueState("Error");
                        } else {
                            oMobile.setValueState("None");
                        }
                    }
                }
            },

            onMemberMobileLiveChange: function (oEvent) {
                const oInput = oEvent.getSource();
                const oSTD = this._getMemberDialogControl("AD_id_STDCode");
                const sSTD = this._getMemberSTDValue();
                let sValue = String(oInput.getValue() || "").replace(/\D/g, "");
                const iMaxLength = sSTD === "+91" ? 10 : 18;
                oInput.setMaxLength(iMaxLength);
                if (sValue.length > iMaxLength) {
                    sValue = sValue.slice(0, iMaxLength);
                }
                oInput.setValue(sValue);
                const oModel = this.getView().getModel("BookingView");
                if (oModel) {
                    oModel.setProperty("/NewMemberDraft/MobileNo", sValue);
                }

                if (!sValue) {
                    oInput.setValueState("None");
                    if (oSTD && !String(oSTD.getSelectedKey() || oSTD.getValue() || "").trim()) {
                        oSTD.setValueState("None");
                    }
                    return;
                }
                if (!/^\+[1-9][0-9]{0,8}$/.test(sSTD)) {
                    if (oSTD) {
                        oSTD.setValueState("Error");
                        oSTD.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                    }
                    oInput.setValueState("Error");
                    oInput.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                    return;
                }
                if (oSTD) {
                    oSTD.setValueState("None");
                }
                const bValid = utils._LCvalidateISDmobile(oInput, sSTD);
                oInput.setValueStateText(this.i18nModel.getText(
                    sSTD === "+91" ? "MSmobileNoValueStateIN" : "MSmobileNoValueStateINT"
                ));
                if (!bValid) {
                    oInput.setValueState("Error");
                }
            },

            onMemberAddressChange: function (oEvent) {
                const oInput = oEvent.getSource();
                const oModel = this.getView().getModel("BookingView");
                if (oModel) {
                    oModel.setProperty("/NewMemberDraft/Address", oInput.getValue() || "");
                }
                oInput.setValueState("None");
            },
            onNewMemberDocumentTypeChange: function (oEvent) {

                const oComboBox = oEvent.getSource();

                const sValue = String(oComboBox.getValue() || "").trim();

                if (!sValue) {
                    oComboBox.setSelectedKey("");
                    oComboBox.setValue("");
                    oComboBox.setValueState("None");
                    this.getView().getModel("BookingView").setProperty("/NewMemberDraft/Documents/0/DocumentType", "");
                    return true;
                }

                const oDocument = this.getView().getModel("BookingView").getProperty("/NewMemberDraft/Documents/0") || {};
                if (String(oDocument.File || "").trim()) {
                    oComboBox.setValueState("None");
                }

                const bValid = utils._LCstrictValidationComboBox(oComboBox, "ID");

                if (bValid) {
                    // The attached file is named after the document type
                    // (see onFileUpload). Read the key from the control rather
                    // than the model, because selectionChange can fire before
                    // the two-way binding has updated it.
                    const sNewDocType = String(oComboBox.getSelectedKey() || "").trim();

                    if (sNewDocType) {
                        this._syncMemberDocumentName(sNewDocType);
                    }
                }

                return bValid;
            },

            /**
             * Renames the currently attached member document so its file name
             * matches the selected document type, preserving the extension.
             * Does nothing when no file is attached.
             *
             * @param {string} [sDocType] document type to use; falls back to
             *                            the value stored in the draft
             */
            _syncMemberDocumentName: function (sDocType) {
                const oModel = this.getView().getModel("BookingView");

                if (!oModel) {
                    return;
                }

                const sCurrentName = String(oModel.getProperty("/NewMemberDraft/Documents/0/FileName") || "").trim();
                const sNewDocType = sDocType ||
                    String(oModel.getProperty("/NewMemberDraft/Documents/0/DocumentType") || "").trim();

                if (!sCurrentName || !sNewDocType || sCurrentName === "Compressing...") {
                    return;
                }

                const sExt = sCurrentName.includes(".") ? sCurrentName.split(".").pop().toLowerCase() : "";
                let sNewName = sNewDocType.toLowerCase().replace(/[^a-z0-9]/g, "_");

                if (sExt) {
                    sNewName += "." + sExt;
                }

                if (sNewName === sCurrentName) {
                    return;
                }

                oModel.setProperty("/NewMemberDraft/Documents/0/FileName", sNewName);
                oModel.refresh(true);
            },

            _getMemberDialogControl: function (sId) {
                return sap.ui.core.Fragment.byId(this.getView().getId(), sId) || sap.ui.getCore().byId(sId);
            },

            onMemberDialogTableUpdateFinished: function () {
                // No-op placeholder required by the fragment's updateFinished binding.
            },

            // OnSubmit: function () {

            //     var oController = this;

            //     MessageBox.information("Documents submitted successfully", {
            //         title: "Success",
            //         actions: [MessageBox.Action.OK],
            //         emphasizedAction: MessageBox.Action.OK,
            //         styleClass: "myUnifiedBtn",
            //         onClose: function (sAction) {
            //             if (sAction === MessageBox.Action.OK) {
            //                 oController.getOwnerComponent()
            //                     .getRouter()
            //                     .navTo("RouteHostel");
            //                 if (oController._oMemberDialog) {
            //                     oController._oMemberDialog.destroy();
            //                     oController._oMemberDialog = null;
            //                 }
            //             }
            //         }
            //     });


            // },
            OnSubmit: async function () {
                var BookingID=this.DecodedBookingID
                var LoginName=this.getOwnerComponent().getModel("LoginModel").getData().UserName 
                if (this._bDocumentSubmitInProgress) {
                    return;
                }

                var oController = this;

                // Get Members data from model
                var aMembers = this.getView().getModel("BookingView").getProperty("/Members") || [];

                var aMissingDocumentMembers = aMembers.filter(function (oMember) {
                    var oDoc = oMember.Documents && oMember.Documents[0];
                    return !oDoc || !String(oDoc.FileName || "").trim();
                });

                if (aMissingDocumentMembers.length) {
                    MessageBox.warning("Please upload document for all members before submitting.", {
                        title: "Document Required",
                        styleClass: "myUnifiedBtn"
                    });
                    return;
                }

                // Create Payload
                const oPayload = {
                    Members: aMembers.map(function (oMember) {

                        const oDoc = oMember.Documents?.[0];

                        return {
                            MemberID: oMember.MemberID || "",
                            Salutation: oMember.Salutation || "",
                            Name: oMember.Name || "",
                            Relation: oMember.Relation || "",
                            Gender: oMember.Gender || "",
                            UserID: oMember.UserID || "",
                            STDCode: oMember.STDCode || "",
                            MobileNo: oMember.MobileNo || "",
                            Address: oMember.Address || "",
                            DateOfBirth: oMember.DateOfBirth
                                ? oMember.DateOfBirth.split("/").reverse().join("-")
                                : "",
                             BookingID: BookingID || "",
                             LoginName: LoginName || "",   

                            Documents: oDoc ? [{
                                DocumentID: oDoc.DocumentID || "",
                                MemberID: oMember.MemberID || "",
                                UserID: oMember.UserID || "",
                                DocumentType: oDoc.DocumentType || "",
                                FileName: oDoc.FileName || "",
                                FileType: oDoc.FileType || "",
                                File: oDoc.File || "",
                                Status: "Updated"
                            }] : []
                        };
                    })
                };


                var oResponse;
                var sSubmitError = "";

                this._bDocumentSubmitInProgress = true;
                this.getBusyDialog();

                try {
                    oResponse = await this.ajaxUpdateWithJQuery("HM_Document", {
                        data: [oPayload]
                    });

                    if (oResponse && (oResponse.success === false || oResponse.error)) {
                        var vBackendError = oResponse.error;
                        var sBackendError = typeof vBackendError === "string"
                            ? vBackendError
                            : vBackendError && vBackendError.message;
                        throw new Error(oResponse.message || sBackendError || this.i18nModel.getText("errorUploadingDocuments"));
                    }
                } catch (oError) {
                    console.error("Document submission failed:", oError);
                    var vResponseError = oError && oError.responseJSON && oError.responseJSON.error;
                    sSubmitError = oError && oError.responseJSON && oError.responseJSON.message ||
                        (typeof vResponseError === "string" ? vResponseError : vResponseError && vResponseError.message) ||
                        oError && oError.message ||
                        this.i18nModel.getText("errorUploadingDocuments");
                } finally {
                    this._bDocumentSubmitInProgress = false;
                    this.closeBusyDialog();
                }

                if (sSubmitError) {
                    MessageBox.error(sSubmitError, {
                        styleClass: "myUnifiedBtn"
                    });
                    return;
                }

                MessageBox.information(oResponse && oResponse.message || "Documents submitted successfully", {
                    title: "Success",
                    actions: [MessageBox.Action.OK],
                    emphasizedAction: MessageBox.Action.OK,
                    styleClass: "myUnifiedBtn",
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.OK) {

                            if (oController._oMemberDialog) {
                                oController._oMemberDialog.destroy();
                                oController._oMemberDialog = null;
                            }
                            oController.CommonLogoutFunction();
                        }
                    }
                });

            },

            onEmailliveChange: function (oEvent) {
                utils._LCvalidateEmail(oEvent);
            },

            onLoginOtpLive: function (oEvent) {
                const vm = this.getView().getModel("LoginViewModel");
                const input = oEvent.getSource();
                let val = oEvent.getParameter("value").replace(/\D/g, "");

                if (val.length > 6) {
                    val = val.slice(0, 6);
                }

                input.setValue(val);
                vm.setProperty("/isOtpEntered", val.length === 6);

                if (!val) {
                    input.setValueState("None");
                } else if (val.length !== 6) {
                    input.setValueState("Error");
                    input.setValueStateText(this.i18nModel.getText("entervaliddigitOTP"));
                } else {
                    input.setValueState("None");
                }
            },

            onPressOTP: async function () {
                const oEmailIDCtrl = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "emailInput");
                const sEmail = oEmailIDCtrl?.getValue()?.trim();

                if (!utils._LCvalidateEmail(oEmailIDCtrl, "ID")) {
                    MessageToast.show(this.i18nModel.getText("MSenterValidEmail"));
                    return;
                }

                if (!this._sDocumentEmail || sEmail.toLowerCase() !== this._sDocumentEmail.toLowerCase()) {
                    oEmailIDCtrl.setValueState("Error");
                    oEmailIDCtrl.setValueStateText("Entered email does not match the email associated with this link.");
                    MessageToast.show("Entered email does not match the email associated with this link.");
                    return;
                }

                oEmailIDCtrl.setValueState("None");

                const payload = {
                    EmailID: sEmail,
                    Type: "OTP"
                };

                this.getBusyDialog();
                try {
                    const oResp = await this.ajaxCreateWithJQuery("HostelSendOTP", payload);

                    if (oResp?.success) {
                        MessageToast.show(oResp.message || this.i18nModel.getText("oTPSentCheckyourEmail"));
                        this._oResetUser = { EmailID: sEmail };

                        const oOtpCtrl = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "otpInput");
                        if (oOtpCtrl) {
                            oOtpCtrl.setValue("");
                            oOtpCtrl.setValueState("None");
                            oOtpCtrl.setValueStateText("");
                            oOtpCtrl.focus();
                        }

                        this._startOtpTimer();
                    } else {
                        MessageToast.show(oResp?.message || this.i18nModel.getText("usernotFoundUnabletoSendOTP"));
                    }
                } catch (err) {
                    const sMsg = err?.responseJSON?.message || err?.message || this.i18nModel.getText("forgotOtpSendFailed");
                    MessageToast.show(sMsg);
                } finally {
                    this.closeBusyDialog();
                }
            },

            _verifyOTPWithBackend: async function (otp) {
                this.getBusyDialog();
                try {
                    const oResp = await this.ajaxReadWithJQuery("HM_Login", {
                        EmailID: this._oResetUser?.EmailID,
                        OTP: otp.trim()
                    });

                    if (oResp?.success === true) {
                        this._oVerifiedUser = oResp?.data?.[0] || null;
                    }

                    return oResp?.success === true;
                } catch (err) {
                    return false;
                } finally {
                    this.closeBusyDialog();
                }
            },

            onSignIn: async function () {
                const oFragment = this._oLoginAlertDialog;
                const ctrlEmailId = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "emailInput");
                const ctrlOTP = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "otpInput");
                const sEmail = ctrlEmailId?.getValue()?.trim();
                const sOTP = ctrlOTP?.getValue()?.trim();

                if (!utils._LCvalidateEmail(ctrlEmailId, "ID")) {
                    MessageToast.show(this.i18nModel.getText("MSenterValidEmail"));
                    return;
                }

                if (!this._sDocumentEmail || sEmail.toLowerCase() !== this._sDocumentEmail.toLowerCase()) {
                    ctrlEmailId.setValueState("Error");
                    ctrlEmailId.setValueStateText("Entered email does not match the email associated with this link.");
                    MessageToast.show("Entered email does not match the email associated with this link.");
                    return;
                }

                ctrlEmailId.setValueState("None");

                if (!sOTP || !/^\d{6}$/.test(sOTP)) {
                    ctrlOTP.setValueState("Error");
                    ctrlOTP.setValueStateText(this.i18nModel.getText("Entervalid6digitOTP"));
                    MessageToast.show(this.i18nModel.getText("Entervalid6digitOTP"));
                    return;
                }

                ctrlOTP.setValueState("None");
                this.getBusyDialog();

                try {
                    const isValid = await this._verifyOTPWithBackend(sOTP);
                    if (!isValid) {
                        MessageToast.show("Incorrect OTP");
                        return;
                    }

                    const user = this._oVerifiedUser;
                    this._oVerifiedUser = null;

                    if (!user?.UserID || user.UserID !== this.sUserID) {
                        MessageToast.show("This verification link does not belong to the entered email.");
                        return;
                    }

                    await this._applyVerifiedUserLogin(user);

                    ctrlEmailId?.setValue("");
                    ctrlOTP?.setValue("");
                    ctrlEmailId?.setValueState("None");
                    ctrlOTP?.setValueState("None");
                    this._resetOtpState();

                    MessageToast.show("Login Successful");
                    this.getView().removeStyleClass("blur-background");

                    if (oFragment) {
                        oFragment.close();
                    }

                    if (this._bPendingDocumentRoute) {
                        this._bPendingDocumentRoute = false;
                        this._openMemberDialog();
                    }
                } catch (err) {
                    MessageToast.show(err.message || "Invalid Credentials, Please try again");
                } finally {
                    this.closeBusyDialog();
                }
            },

            _startOtpTimer: function () {
                const vm = this.getView().getModel("LoginViewModel");
                const START = 20;

                this._clearOtpTimer();
                vm.setProperty("/canResendOTP", false);
                vm.setProperty("/otpTimer", START);
                vm.setProperty("/otpButtonText", "Resend OTP (" + START + "s)");

                this._otpInterval = setInterval(() => {
                    let remaining = vm.getProperty("/otpTimer") - 1;

                    if (remaining <= 0) {
                        this._clearOtpTimer();
                        vm.setProperty("/otpTimer", 0);
                        vm.setProperty("/otpButtonText", "Resend OTP");
                        vm.setProperty("/canResendOTP", true);
                        return;
                    }

                    vm.setProperty("/otpTimer", remaining);
                    vm.setProperty("/otpButtonText", "Resend OTP (" + remaining + "s)");
                }, 1000);
            },

            _clearOtpTimer: function () {
                if (this._otpInterval) {
                    clearInterval(this._otpInterval);
                    this._otpInterval = null;
                }
            },

            _resetOtpState: function () {
                const vm = this.getView().getModel("LoginViewModel");

                this._clearOtpTimer();
                vm.setProperty("/otpTimer", 0);
                vm.setProperty("/canResendOTP", true);
                vm.setProperty("/otpButtonText", "Send OTP");
                vm.setProperty("/showOTPField", false);
                vm.setProperty("/isOtpEntered", false);
            },

            onDialogClose: function () {
                const oEmail = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "emailInput");
                const oOTP = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "otpInput");

                if (oEmail) {
                    oEmail.setValue("");
                    oEmail.setValueState("None");
                    oEmail.setValueStateText("");
                }

                if (oOTP) {
                    oOTP.setValue("");
                    oOTP.setValueState("None");
                    oOTP.setValueStateText("");
                }

                this._resetOtpState();
                this._bPendingDocumentRoute = false;
                this._oResetUser = null;
                this._oVerifiedUser = null;
                this.getView().removeStyleClass("blur-background");

                if (this._oLoginAlertDialog) {
                    this._oLoginAlertDialog.close();
                }
            },

            onMemberSearch: function (oEvent) {
                const sValue = String(oEvent.getParameter("newValue") || oEvent.getParameter("query") || "").trim();
                // The fragment is created with the view id prefix, so the table id is
                // "<viewId>--abmemberSelectTable". Try the fragment lookup first,
                // then the fallback global id.
                const oTable = this._getMemberDialogControl("abmemberSelectTable") ||
                    this.getView().byId("abmemberSelectTable") ||
                    sap.ui.getCore().byId("abmemberSelectTable");
                const oBinding = oTable && oTable.getBinding("items");
                let aFilters = [];

                if (!oBinding) {
                    return;
                }

                if (sValue) {
                    aFilters = [new Filter({
                        filters: [
                            new Filter("Name", FilterOperator.Contains, sValue),
                            new Filter("Relation", FilterOperator.Contains, sValue),
                            new Filter("Gender", FilterOperator.Contains, sValue),
                            new Filter("STDCode", FilterOperator.Contains, sValue),
                            new Filter("MobileNo", FilterOperator.Contains, sValue),
                            new Filter("Address", FilterOperator.Contains, sValue),
                            new Filter("Documents/0/DocumentType", FilterOperator.Contains, sValue),
                            new Filter("Documents/0/FileName", FilterOperator.Contains, sValue)
                        ],
                        and: false
                    })];
                }

                oBinding.filter(aFilters);
            },
        });
});
