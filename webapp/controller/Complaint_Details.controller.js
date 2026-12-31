sap.ui.define([
    "./BaseController",
    "../model/formatter",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/ui/export/Spreadsheet",
    "../utils/validation"
], function (BaseController, Formatter, JSONModel, MessageToast, Spreadsheet, utils) {
    "use strict";

    return BaseController.extend("sap.ui.com.project1.controller.Complaint_Details", {
        Formatter: Formatter,

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteComplaintDetails").attachMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function (oEvent) {
             const oArguments =
                        oEvent.getParameter("arguments") || {};

            this.sPath = oArguments.sPath;
            this.getBusyDialog();
            this.getView().byId("CD_id_PropertyName").setSelectedKey("")
            this.getView().byId("CD_id_PropertyName").setValue("")
            this.getView().byId("PCD_id_RoomNo").setSelectedKey("")
            this.getView().byId("CD_id_Status").setSelectedKey("")
            this.getView().byId("CD_id_ComplaintType").setSelectedKey("")
            this._setCurrentMonthComplaintDate();
            const bLoginOk = await this.commonLoginFunction();
            if (!bLoginOk) return;
            this._ViewDatePickersReadOnly(["CD_id_EstimatedDate", "CD_id_ResolutionDate"],this.getView());

            await this._loadBranchCode()
            await this.CD_read(true)
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();

            this.CD_Staff()

        },
         getGroupHeader: function (oGroup) {
                    return this.getStyledGroupHeader(oGroup);
                },
        _loadBranchCode: async function () {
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
            } else if (oExistingModel.Role === "SuperAdmin") {
                filters.BranchID = "";
            } else {
                filters.BranchID = oExistingModel.BranchCode;
            }
            try {
                const oResponse = await this.ajaxReadWithJQuery("HM_BranchData", filters);
                const aBranches = Array.isArray(oResponse?.data) ? oResponse.data : (oResponse?.data ? [oResponse.data] : []);
                const oBranchModel = new JSONModel(aBranches);
                this.getView().setModel(oBranchModel, "BranchModel");
            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText);
            }
        },
        CD_Staff: function () {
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
                filters.BranchCode = aBranchCodes;
            } else if (oExistingModel.Role === "SuperAdmin") {
                filters.BranchCode = "";
            } else {
                filters.BranchCode = oExistingModel.BranchCode;
            }
            this.ajaxReadWithJQuery("HM_StaffContact", filters).then((oData) => {
                var oFCIAerData = Array.isArray(oData.data) ? oData.data : [oData.data];


                // Map BranchCode to BranchName directly in response
                var Staffmodel = new JSONModel(oFCIAerData);
                this.getView().setModel(Staffmodel, "StaffModel");


            })
            this.closeBusyDialog()
        },
        _setCurrentMonthComplaintDate: function () {
            const oRange = this.byId("CD_id_ComplaintDate");
            if (!oRange) {
                return;
            }

            const oToday = new Date();
            const iYear = oToday.getFullYear();
            const iMonth = oToday.getMonth();

            oRange.setDateValue(new Date(iYear, iMonth, 1));
            oRange.setSecondDateValue(new Date(iYear, iMonth + 1, 0));
            oRange.setValueState("None");
            oRange.setValueStateText("");
        },

        _parseComplaintDate: function (vDate) {
            if (!vDate) {
                return null;
            }

            if (typeof vDate === "string") {
                const sIso = vDate.slice(0, 10);
                const aParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sIso);
                if (aParts) {
                    return new Date(Number(aParts[1]), Number(aParts[2]) - 1, Number(aParts[3]));
                }
            }

            const dDate = new Date(vDate);
            return Number.isNaN(dDate.getTime()) ? null : dDate;
        },

        _getComplaintDateRange: function () {
            const oRange = this.byId("CD_id_ComplaintDate");

            if (!oRange) {
                return { dStart: null, dEnd: null, bValid: true };
            }

            const dFrom = oRange.getDateValue();
            const dTo = oRange.getSecondDateValue();
            const bHasFrom = !!dFrom;
            const bHasTo = !!dTo;

            if ((bHasFrom && !bHasTo) || (!bHasFrom && bHasTo) || (bHasFrom && bHasTo && dFrom > dTo)) {
                oRange.setValueState("Error");
                oRange.setValueStateText(this.i18nModel.getText("subscriptionDateRangeValidation"));
                return { dStart: null, dEnd: null, bValid: false };
            }

            oRange.setValueState("None");
            oRange.setValueStateText("");

            const dStart = bHasFrom ? new Date(dFrom) : null;
            const dEnd = bHasTo ? new Date(dTo) : null;

            if (dStart) {
                dStart.setHours(0, 0, 0, 0);
            }
            if (dEnd) {
                dEnd.setHours(23, 59, 59, 999);
            }

            return { dStart: dStart, dEnd: dEnd, bValid: true };
        },

        CD_Search:function(){
            if(!this.byId("CD_id_PropertyName").getSelectedKey() && !this.byId("PCD_id_RoomNo").getSelectedKey() && !this.byId("CD_id_Status").getSelectedKey() && !this.byId("CD_id_ComplaintType").getSelectedKey()){

            this.CD_read(true)
            }else{
                this.CD_read(false)
            }
        },
        CD_read: async function (flag) {
            const oExistingModel = this.getOwnerComponent().getModel("LoginModel").getData();
            const omainModel = this.getOwnerComponent().getModel("mainModel")?.getData() || [];



            const sBranchCode = this.byId("CD_id_PropertyName").getSelectedKey();

            const sRoomNo = this.byId("PCD_id_RoomNo").getSelectedKey()
                || this.byId("PCD_id_RoomNo").getValue();


            const sStatus = this.byId("CD_id_Status").getSelectedKey()
                || this.byId("CD_id_Status").getValue();

            const sComplaintType = this.byId("CD_id_ComplaintType").getSelectedKey()
                || this.byId("CD_id_ComplaintType").getValue();

            let aBranchCodes = "";

            if (Array.isArray(omainModel) && omainModel.length) {
                aBranchCodes = omainModel.map(item => item.BranchID).flat().filter(Boolean).join(",");
            } else if (oExistingModel.BranchCode) {
                aBranchCodes = oExistingModel.BranchCode;
            }

            let filters = {};

            if (oExistingModel.Role === "Admin" && aBranchCodes) {
                filters.BranchCode = aBranchCodes;
            } else if (oExistingModel.Role === "SuperAdmin") {
                filters.BranchCode = "";
            } else {
                filters.BranchCode = oExistingModel.BranchCode;
            }
            if (sBranchCode) filters.BranchCode = sBranchCode;
            if (sRoomNo) filters.RoomNo = sRoomNo;
            if (sStatus) filters.Status = sStatus;

            this.getBusyDialog()
            await this.ajaxReadWithJQuery("HM_Complaint", filters).then((oData) => {
                var oFCIAerData = Array.isArray(oData.commentData) ? oData.commentData : [oData.commentData];

                const branchData = this.getView().getModel("BranchModel")?.getData()
                    || this.getView().getModel("sBRModel")?.getData() || [];

                // Map BranchCode to BranchName directly in response
                var response = oFCIAerData.map(complain => {
                    const branch = branchData.find(br => br.BranchID === complain.BranchCode);
                    return {
                        ...complain,
                        BranchName: branch ? branch.Name : complain.BranchID
                    };
                });
                if (flag===true) {
                    this._originalRoomdata = response;
                }

                // Complaint Date range filter (applied on ComplaintRaisedDate)
                const oDateRange = this._getComplaintDateRange();
                if (!oDateRange.bValid) {
                    return;
                }

                const aVisibleData = response.filter(item => {
                    if (sComplaintType && String(item.ComplaintType || "").trim() !== sComplaintType) {
                        return false;
                    }

                    if (!oDateRange.dStart && !oDateRange.dEnd) {
                        return true;
                    }

                    const dRaised = this._parseComplaintDate(item.ComplaintRaisedDate);
                    if (!dRaised) {
                        return false;
                    }

                    return (!oDateRange.dStart || dRaised >= oDateRange.dStart) &&
                        (!oDateRange.dEnd || dRaised <= oDateRange.dEnd);
                });

                var model = new JSONModel(aVisibleData);
                this.getView().setModel(model, "ComplaintModel");

                this._populateUniqueFilterValues(this._originalRoomdata);

            })
            this.closeBusyDialog()

        },
        _populateUniqueFilterValues: function (data) {
            let uniqueValues = {
                PCD_id_RoomNo: new Set(),
                CD_id_Status: new Set(),
                CD_id_ComplaintType: new Set(),
            };

            data.forEach(item => {

                if (item.RoomNo && item.RoomNo.trim()) {
                    uniqueValues.PCD_id_RoomNo.add(item.RoomNo.trim());
                }
                if (item.Status && item.Status.trim()) {
                    uniqueValues.CD_id_Status.add(item.Status.trim());
                }
                if (item.ComplaintType && item.ComplaintType.trim()) {
                    uniqueValues.CD_id_ComplaintType.add(item.ComplaintType.trim());
                }
            });

            let oView = this.getView();

            ["PCD_id_RoomNo", "CD_id_Status", "CD_id_ComplaintType"].forEach(field => {
                let oComboBox = oView.byId(field);
                if (!oComboBox) return;

                oComboBox.destroyItems();
                Array.from(uniqueValues[field]).sort().forEach(value => {
                    oComboBox.addItem(
                        new sap.ui.core.Item({
                            key: value,
                            text: value
                        })
                    );
                });
            });
        },
        createTableSheet: function () {
            return [{
                label: "Property Name",
                property: "BranchName",
                type: "string"
            },
                {
                label: "Name",
                property: "RaisedBy",
                type: "string"
            },
            {
                label: "Complaint Type",
                property: "ComplaintType",
                type: "string"
            },
            {
                label: "Description",
                property: "Description",
                type: "string"
            },
            {
                label: "Complaint Date",
                property: "ComplaintRaisedDate",
                type: "string"
            },
            {
                label: "Room No",
                property: "RoomNo",
                type: "string"
            },
            {
                label: "Estimat Date",
                property: "EstimatDate",
                type: "string",
                inputFormat: "string"
            },
            {
                label: "Status",
                property: "Status",
                type: "string"
            },
            {
                label: "Assigned To",
                property: "AssignedBy",
                type: "string"
            },
            {
                label: "Resolution Date",
                property: "ResolutionDate",
                type: "string"
            },
            {
                label: "Comments",
                property: "Comment",
                type: "string"
            }
            ]
        },
        
        CD_onDownload: function () {
            const oModel = this.byId("idPOTable1").getModel("ComplaintModel").getData();
            if (!oModel || oModel.length === 0) {
                MessageToast.show(this.i18nModel.getText("MSnodata"));
                return;
            }
            const safeDate = (value) => {
                if (!value || value === 0 || value === "0" || value === "00000000") {
                    return "";
                }
                const formatted = Formatter.formatDate(value);
                if (!formatted || formatted === "Invalid Date" || formatted.includes("1899")) {
                    return "";
                }
                return formatted;
            };

            const adjustedData = oModel.map(item => ({
                ...item,
                ComplaintRaisedDate: safeDate(item.ComplaintRaisedDate),
                EstimatDate: safeDate(item.EstimatDate),
                ResolutionDate: safeDate(item.ResolutionDate),
                Comment: item.Comment || "" 
            }));
            const aCols = this.createTableSheet();
            const oSettings = {
                workbook: {
                    columns: aCols,
                    hierarchyLevel: "Level",
                    context: {
                        sheetName: "Complaint Details"
                    }
                },
                dataSource: adjustedData,
                fileName: "Complain_Details.xlsx",
                worker: false
            };
            const oSheet = new sap.ui.export.Spreadsheet(oSettings);

            oSheet.build().then(() => {
                MessageToast.show(this.i18nModel.getText("MSdownloadedsuccess"));
            }).finally(() => {
                oSheet.destroy();
            });
        },

        CD_Dashboard: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteComplainDashboard", {
                sPath: "Complaindetails",
            });
        },
        CD_Assign: async function () {

            var StaffModel = this.getView().getModel("StaffModel").getData();

            var table = this.byId("idPOTable1");

            var selected = table.getSelectedItem();

            if (!selected) {
                MessageToast.show(this.i18nModel.getText("pleaseSelectRecordtoAssign"));
                return;
            }

            var Model = selected.getBindingContext("ComplaintModel");
            var data = Model.getObject();
            var Staffs = StaffModel.filter(function (element) {
                return element.BranchCode.includes(data.BranchCode);
            });
            var oFilteredModel = new sap.ui.model.json.JSONModel(Staffs);
            this.getView().setModel(oFilteredModel, "FilteredStaffModel");

            this.flag = false
            if (data.Status === "Resolved") {
                MessageToast.show(this.i18nModel.getText("wecannotAssign"));
                return;
            }
            var oView = this.getView()
            if (!this.CD_Dialog) {
                this.CD_Dialog = sap.ui.xmlfragment(
                    oView.getId(),
                    "sap.ui.com.project1.fragment.Complain_Assign",
                    this
                );
                oView.addDependent(this.CD_Dialog);
            }
            this.CD_Dialog.open();
            this.byId("CD_id_ResolutionDate").setVisible(false);
            this.byId("CD_id_Comments").setVisible(false);

            if (data.Status === "Pending") {
                this.byId("CD_id_Assignedto").setVisible(true).setSelectedKey("").setValueState("None") ;
                this.byId("CD_id_EstimatedDate").setVisible(true).setValue("").setMinDate(new Date(data.ComplaintRaisedDate)).setValueState("None");
            } else {
                this.byId("CD_id_Assignedto").setValueState("None");
                var oAssignedTo = this.byId("CD_id_Assignedto");
oAssignedTo.setVisible(true);
oAssignedTo.setSelectedItem(
    oAssignedTo.getItems().find(item => item.getAdditionalText() === data.AssignedBy)
        || oAssignedTo.getItems().find(item => (item.getKey() || "").trim() === (data.AssignedToMail || "").trim())
);
                this.byId("CD_id_EstimatedDate").setVisible(true).setValue(Formatter.formatDate(data.EstimatDate)).setMinDate(new Date(data.ComplaintRaisedDate)).setValueState("None");
            }
        },
        CD_onPressClear: function () {
            this.getView().byId("CD_id_PropertyName").setSelectedKey("")
            this.getView().byId("CD_id_PropertyName").setValue("")
            this.getView().byId("PCD_id_RoomNo").setSelectedKey("")
            this.getView().byId("CD_id_Status").setSelectedKey("")
            this.getView().byId("CD_id_ComplaintType").setSelectedKey("")

            // Same toggle as the complaint dashboard: first clear empties the
            // date range, pressing clear again refills the current month.
            const oRange = this.byId("CD_id_ComplaintDate");

            if (!oRange) {
                return;
            }

            if (oRange.getDateValue() || oRange.getSecondDateValue() || oRange.getValue()) {
                oRange.setDateValue(null);
                oRange.setSecondDateValue(null);
                oRange.setValue("");
                oRange.setValueState("None");
                oRange.setValueStateText("");
            } else {
                this._setCurrentMonthComplaintDate();
            }
        },
        CD_viewDescription: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("ComplaintModel");
            var oData = oContext ? oContext.getObject() : {};
            var oBundle = this.getView().getModel("i18n").getResourceBundle();

            this.openDetailsViewDialog(oBundle.getText("Description"), oData.Description || "");
        },

        CD_viewComment: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("ComplaintModel");
            var oData = oContext ? oContext.getObject() : {};
            var oBundle = this.getView().getModel("i18n").getResourceBundle();

            this.openDetailsViewDialog(oBundle.getText("comments"), oData.Comment || "");
        },

        CD_viewimage: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("ComplaintModel");
            var oData = oContext.getObject();

            if (!oData.File || !oData.File.length) {
                sap.m.MessageBox.information(
                    this.getView().getModel("i18n").getResourceBundle().getText("noImageUploaded"),
                    {
                        title: this.getView().getModel("i18n").getResourceBundle().getText("Information"),
                        styleClass: "myUnifiedBtn"
                    }
                );
                return;
            }

            var sBase64 = oData.File.replace(/\s/g, "");
            var sPhotoName = oData.FileName || this.i18nModel.getText("complaintRoomPhoto");
            if (sBase64 && !sBase64.startsWith("data:image")) {
                sBase64 = "data:image/jpeg;base64," + sBase64;
            }
            const sImageSrc = sBase64.includes("data:") ? sBase64 : `data:${oData.FileType || "image/jpeg"};base64,${sBase64}`;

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
                        title: sPhotoName || this.i18nModel.getText("documentPreview"),
                        contentWidth: finalWidth + "px",
                        contentHeight: finalHeight + "px",
                        draggable: true,
                        resizable: true,
                        contentPadding: "0rem",
                        horizontalScrolling: false,
                        verticalScrolling: false,
                        content: [oHtml],
                        beginButton: new sap.m.Button({
                            text: this.i18nModel.getText("close"),
                            addstyleClass: "myUnifiedBtn",
                            press: () => this._oComplaintPreviewDialog.close()
                        }),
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
        },
        onNavBack: function () {
             if (this.sPath === "Dashboard") {
                var oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteComplainDashboard",{ sPath: "Complaindashboard" });
            } else {
                var oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("TilePage");
            }

        },
        onAddComplainSave: async function () {
            var Assignedto = this.byId("CD_id_Assignedto").getSelectedItem()?.getAdditionalText()
            var EstimatDate = this.byId("CD_id_EstimatedDate").getValue()
            var ResolutionDate = this.byId("CD_id_ResolutionDate").getValue()
            var Comments = this.byId("CD_id_Comments").getValue()

            var table = this.byId("idPOTable1");
            var selected = table.getSelectedItem();

            if (!selected) {
                sap.m.MessageToast.show(
                    this.i18nModel.getText("pleaseSelectRecordtoAssignRoom")
                );
                return;
            }

            var oContext = selected.getBindingContext("ComplaintModel");
            var Complaint = oContext.getObject();

            if (Complaint.Status === "Pending" || Complaint.Status === "In Progress" && this.flag === false) {
                if (
                    !utils._LCvalidateMandatoryField(this.getView().byId("CD_id_Assignedto"), "ID") ||
                    !utils._LCvalidateMandatoryField(this.getView().byId("CD_id_EstimatedDate"), "ID")

                ) {
                    sap.m.MessageToast.show(
                        this.i18nModel.getText(
                            "pleaseFillallRequiredFieldsCorrectlybeforeSaving"
                        )
                    );
                    return;
                }
            }

            if (Complaint.Status === "In Progress" && this.flag === true) {
                if (
                    !utils._LCvalidateMandatoryField(this.getView().byId("CD_id_ResolutionDate"), "ID") ||
                    !utils._LCvalidateMandatoryField(this.getView().byId("CD_id_Comments"), "ID")
                ) {
                    sap.m.MessageToast.show(
                        this.i18nModel.getText(
                            "pleaseFillallRequiredFieldsCorrectlybeforeSaving"
                        )
                    );
                    return;
                }
            }
            let payload;
            if ((Complaint.Status === "Pending" || Complaint.Status === "In Progress") && this.flag === false) {
                payload = {
                    AssignedBy: Assignedto, 
                    EstimatDate: EstimatDate.includes("-") ? EstimatDate : EstimatDate.split("/").reverse().join("-"),
                    Status: "In Progress",
                    ccmailids:Complaint.CustomerEmail,
                    AssignedToMail: this.byId("CD_id_Assignedto").getSelectedKey(),
                    BranchName: Complaint.BranchName,
                    RoomNo: Complaint.RoomNo,
                    ComplaintType: Complaint.ComplaintType,
                    Description:Complaint.Description,
                    CustomerName: Complaint.CustomerName,
                    Updated: Complaint.Status === "In Progress"
                };
            } else if ((Complaint.Status === "In Progress" || Complaint.Status === "Resolved") && this.flag === true) {
                const loginResponse = await this.ajaxReadWithJQuery("HM_StaffEmailIDs", {
                    BranchCode: Complaint.BranchCode
                });
            const ccemailIds = (loginResponse.data || [])
                .map(item => item.EmailID?.trim())
                .filter(Boolean)
                .join(",");

                payload = {
                    ResolutionDate: ResolutionDate.split("/").reverse().join("-") || "",
                    Comment: Comments,
                    Status: "Resolved",
                    ComplaintID: Complaint.ComplaintID,
                    ComplaintType: Complaint.ComplaintType,
                    CustomerName: Complaint.CustomerName,
                    emailIds: Complaint.CustomerEmail,
                    RoomNo: Complaint.RoomNo,
                    BranchName: Complaint.BranchName,
                    ccmailids:ccemailIds
                };
            } else {
                MessageToast.show(this.i18nModel.getText(this.flag ? "wecannotresolve" : "wecannotAssign"));
                return;
            }
            this.getBusyDialog()

            await this.ajaxUpdateWithJQuery("HM_Complaint", {
                data: payload,
                filters: {
                    ComplaintID: Complaint.ComplaintID
                },
            });
            this.CD_read(true)
            MessageToast.show(this.i18nModel.getText("ComplaintUpdatedSuccessfully"));

            var table = this.byId("idPOTable1");
            table.removeSelections();
            this.byId("CD_id_resolveBtn").setEnabled(false);
            this.byId("CD_id_assignBtn").setEnabled(false);
            this.CD_Dialog.close();

        },
        onAddComplainCancel: function () {
            var table = this.byId("idPOTable1");
            table.removeSelections();
            this.byId("CD_id_resolveBtn").setEnabled(false);
            this.byId("CD_id_assignBtn").setEnabled(false);
            this.CD_Dialog.close();

        },
        onNoOfPersonInputLiveChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent.getSource(), "ID");
        },
        onCommentsLiveChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent.getSource(), "ID");
        },
        CD_onSelectionChange: function () {
            var oTable = this.byId("idPOTable1");
            var oSelected = oTable.getSelectedItem();
            var oResolveBtn = this.byId("CD_id_resolveBtn");
            var oAssignBtn = this.byId("CD_id_assignBtn");

            if (!oSelected) {
                if (oResolveBtn) {
                    oResolveBtn.setEnabled(false);
                }
                if (oAssignBtn) {
                    oAssignBtn.setEnabled(false);
                }
                return;
            }

            var oData = oSelected.getBindingContext("ComplaintModel").getObject();
            var bResolved = oData.Status === "Resolved";

            if (oResolveBtn) {
                oResolveBtn.setEnabled(!bResolved);
            }
            if (oAssignBtn) {
                oAssignBtn.setEnabled(!bResolved);
            }
        },
        CD_resolve: function () {
            var table = this.byId("idPOTable1");
            var selected = table.getSelectedItem();

            if (!selected) {
                MessageToast.show(this.i18nModel.getText("pleaseSelectRecordtoresolve"));
                return;
            }

            var Model = selected.getBindingContext("ComplaintModel");
            var data = Model.getObject();
            this.flag = true
            if (data.Status === "Resolved") {
                MessageToast.show(this.i18nModel.getText("alreadyResolved"));
                this.byId("CD_id_resolveBtn").setEnabled(false);
                return;
            }
            if (data.Status === "Pending") {
                MessageToast.show(this.i18nModel.getText("wecannotresolve"));
                return;
            }
            var oView = this.getView()
            if (!this.CD_Dialog) {
                this.CD_Dialog = sap.ui.xmlfragment(
                    oView.getId(),
                    "sap.ui.com.project1.fragment.Complain_Assign",
                    this
                );
                oView.addDependent(this.CD_Dialog);
            }
            this.CD_Dialog.open();
            this.byId("CD_id_Assignedto").setVisible(false);
            this.byId("CD_id_EstimatedDate").setVisible(false);
            if (data.Status === "In Progress") {
                this.byId("CD_id_ResolutionDate").setVisible(true).setValue("").setMinDate(new Date(data.ComplaintRaisedDate)).setValueState("None");
                this.byId("CD_id_Comments").setVisible(true).setValue("").setValueState("None");
            } else {
                this.byId("CD_id_ResolutionDate").setVisible(true).setValue(Formatter.formatDate(data.ResolutionDate)).setMinDate(new Date(data.ComplaintRaisedDate)).setValueState("None");
                this.byId("CD_id_Comments").setVisible(true).setValue((data.Comment)).setValueState("None");
            }


        },
        onHome: function () {
            this.CommonLogoutFunction();
            this.getView().getModel("ComplaintModel").setData({});
        },
    });
});