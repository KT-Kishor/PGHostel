sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/core/Fragment",
    "../model/formatter",
    "../utils/validation"
], function (BaseController, JSONModel, MessageToast, MessageBox, Filter, FilterOperator, Fragment, Formatter, utils) {
    "use strict";

    return BaseController.extend("sap.ui.com.project1.controller.MyBookings", {
        Formatter: Formatter,

        onInit: function () {
            var oMyBookingsModel = new JSONModel(this._getInitialData());
            this.getView().setModel(oMyBookingsModel, "myBookings");
            this.getView().setModel(oMyBookingsModel, "profileData");
            this.getView().setModel(new JSONModel(this._getInitialComplaintData()), "complaintTemp");
            this.getView().setModel(new JSONModel({ mode: "CREATE" }), "viewModel");
            this.getView().setModel(new JSONModel({ visible: true }), "VisibleModel");
            this.getView().setModel(new JSONModel({}), "Member");
            this.getView().setModel(new JSONModel({
                focusedDate: new Date(2000, 0, 1),
                minDate: new Date(1950, 0, 1),
                maxdate: new Date()
            }), "controller");
            this.getView().setModel(new JSONModel({
                fullname: "",
                Email: "",
                Mobileno: "",
                password: "",
                comfirmpass: ""
            }), "LoginMode");
            // Acknowledgement state for the Deactivate Account dialog
            this.getView().setModel(new JSONModel({
                acknowledged: false,
                consequenceDeleted: "",
                showVendorMessage: false,
                vendorMessage: "",
                consequenceInaccessible: ""
            }), "deactivateModel");
            // Request Support dialog state (identity comes from HM_Login)
            this.getView().setModel(new JSONModel({
                TicketID: "",
                dialogTitle: "Support Request",
                IssueName: "",
                IssueType: "",
                IssueDescription: "",
                RaisedBy: "",
                Email: "",
                UserID: ""
            }), "MP_SupportModel");
            // Single image list of the Request Support dialog
            this.getView().setModel(new JSONModel([]), "MP_SupportImages");

            this.getOwnerComponent().getRouter().getRoute("RouteMyBookings").attachMatched(this._onRouteMatched, this);
        },

        _getInitialData: function () {
            return {
                bookings: [],
                Members: [],
                Payments: [],
                complain: [],
                damage: [],
                supportTickets: [],
                bookingCount: 0,
                memberCount: 0,
                paymentCount: 0,
                complainCount: 0,
                damageCount: 0,
                supportCount: 0,
                BranchCombo: [],
                AsgnRoomNo: [],
                hasAssignedBooking: false,
                selectedTab: "Booking History",
                // Profile header state
                isEditMode: false,
                isLoading: true,
                photo: "",
                initials: "",
                name: "",
                UserID: "",
                Salutation: "",
                email: "",
                phone: "",
                dob: "",
                gender: "",
                address: "",
                State: "",
                Country: "",
                City: "",
                STDCode: "",
                role: "",
                type: ""
            };
        },

        _getInitialComplaintData: function () {
            return {
                ComplaintID: "",
                ComplaintType: "",
                RoomNo: "",
                RoomCombo: [],
                Description: "",
                BranchCode: "",
                FileName: "",
                FileType: "",
                FileContent: "",
                Documents: [],
                isEditMode: false,
                BookingID: "",
                CustomerName: ""
            };
        },

        _onRouteMatched: async function () {
            var oProfileModel = this.getView().getModel("profileData");
            this._applyStoredLanguage();

            if (oProfileModel) {
                oProfileModel.setProperty("/isEditMode", false);
                oProfileModel.setProperty("/isLoading", true);
                this._setProfileLoading(true);
            }
            this._oSupportUserContext = null;
            this.clearProfileValueStates();

            // Inline typing in the DOB picker is disabled; the calendar is
            // opened by the field click instead (same behaviour as profile).
            if (!this._bDobReadOnlySet) {
                this._bDobReadOnlySet = true;
                this._ViewDatePickersReadOnly(["id_dob1"], this.getView());
            }

            var bLoggedIn = await this.commonLoginFunction("MyBookings");
            if (!bLoggedIn) {
                this._setProfileLoading(false);
                return;
            }

            this._populateProfileData();

            this.byId("idMyBookingsTabHeader").setSelectedKey("Booking History");
            this.getView().getModel("myBookings").setProperty("/selectedTab", "Booking History");
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
            await this._loadBookings();

            this._applyCountryStateCityFilters();
            this._setProfileLoading(false);
        },

        /* ==================== PROFILE HEADER ==================== */

        _populateProfileData: function () {
            var oModel = this.getView().getModel("profileData");
            var oUser = this._getLoggedInUser();
            // LoginModel is the authoritative source; this only fills fields
            // it does not carry (e.g. State / City after a fresh login).
            var oLoginSource = this.getView().getModel("LoginModel") ||
                this.getOwnerComponent().getModel("LoginModel") ||
                sap.ui.getCore().getModel("LoginModel");
            var oProfileUser = oLoginSource && oLoginSource.getData ? oLoginSource.getData() : {};
            this._oLoggedInUser = oUser;

            var sPhoto = oUser.FileContent
                ? "data:image/png;base64," + oUser.FileContent
                : (String(oUser.Photo || "").indexOf("data:") === 0 ? oUser.Photo : "");
            var sName = oUser.UserName || oUser.EmployeeName || "";

            oModel.setProperty("/photo", sPhoto);
            oModel.setProperty("/initials", sName ? sName.charAt(0).toUpperCase() : "");
            oModel.setProperty("/name", sName);
            oModel.setProperty("/UserID", oUser.UserID || oUser.EmployeeID || "");
            oModel.setProperty("/Salutation", oUser.Salutation || "");
            oModel.setProperty("/email", oUser.EmailID || "");
            oModel.setProperty("/phone", oUser.MobileNo || "");
            oModel.setProperty("/dob", oUser.DateofBirth || oUser.DateOfBirth || "");
            oModel.setProperty("/gender", oUser.Gender || "");
            oModel.setProperty("/address", oUser.Address || oProfileUser.Address || "");
            oModel.setProperty("/State", oUser.State || oProfileUser.State || "");
            oModel.setProperty("/Country", oUser.Country || oProfileUser.Country || "");
            oModel.setProperty("/City", oUser.City || oProfileUser.City || "");
            oModel.setProperty("/STDCode", oUser.STDCode || oProfileUser.STDCode || "");
            oModel.setProperty("/stdCode", oUser.STDCode || "");
            oModel.setProperty("/role", oUser.Role || "");
            oModel.setProperty("/type", oUser.Type || "");
            oModel.setProperty("/isEditMode", false);
            oModel.setProperty("/isLoading", false);
        },

        _setProfileLoading: function (bLoading) {
            var aForms = [
                this.byId("id_profileDisplayForm"),
                this.byId("id_profileEditForm")
            ];
            var oBookingTable = this.byId("Id_MyBookingTable");
            var oAvatarShimmer = this.byId("id_avatarShimmer");

            if (this._iProfileFadeTimer) {
                clearTimeout(this._iProfileFadeTimer);
                this._iProfileFadeTimer = null;
            }

            if (bLoading) {
                aForms.forEach(function (oForm) {
                    if (oForm) {
                        oForm.toggleStyleClass("profileLoadingFields", true);
                        oForm.toggleStyleClass("profileFadingOut", false);
                    }
                });
                if (oBookingTable) {
                    oBookingTable.toggleStyleClass("profileTableLoading", true);
                    oBookingTable.toggleStyleClass("profileTableFading", false);
                }
                if (oAvatarShimmer) {
                    oAvatarShimmer.setVisible(true);
                    oAvatarShimmer.toggleStyleClass("profileFadingOut", false);
                }
                return;
            }

            aForms.forEach(function (oForm) {
                if (oForm) {
                    oForm.toggleStyleClass("profileFadingOut", true);
                }
            });
            if (oBookingTable) {
                oBookingTable.toggleStyleClass("profileTableFading", true);
            }
            if (oAvatarShimmer) {
                oAvatarShimmer.toggleStyleClass("profileFadingOut", true);
            }

            this._iProfileFadeTimer = setTimeout(function () {
                this._iProfileFadeTimer = null;
                aForms.forEach(function (oForm) {
                    if (oForm) {
                        oForm.removeStyleClass("profileLoadingFields");
                        oForm.removeStyleClass("profileFadingOut");
                    }
                });
                if (oBookingTable) {
                    oBookingTable.removeStyleClass("profileTableLoading");
                    oBookingTable.removeStyleClass("profileTableFading");
                }
                if (oAvatarShimmer) {
                    oAvatarShimmer.setVisible(false);
                }
            }.bind(this), 520);
        },

        clearProfileValueStates: function () {
            var aControls = [
                "id_Name1", "id_mail1", "id_dob1", "id_country1", "id_state1",
                "id_city1", "id_std1", "id_phone1", "id_gender1", "id_address1"
            ];
            aControls.forEach(function (sId) {
                var oControl = this.byId(sId);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                }
            }.bind(this));
        },

        _resetValidationStates: function () {
            var aControls = [
                "id_Name1", "id_mail1", "id_dob1", "id_country1", "id_state1",
                "id_city1", "id_phone1", "id_gender1", "id_address1"
            ];
            aControls.forEach(function (sId) {
                var oControl = this.byId(sId);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                }
                if (oControl && oControl.setValueStateText) {
                    oControl.setValueStateText("");
                }
            }.bind(this));
        },

        /* ==================== LANGUAGE ==================== */

        _applyStoredLanguage: function () {
            var sLanguage = localStorage.getItem("selectedLanguage") || "en";
            sap.ui.getCore().getConfiguration().setLanguage(sLanguage);

            var oLocaleMap = {
                "en": "English",
                "kn": "ಕನ್ನಡ",
                "hi": "हिन्दी",
                "kan": "ಕನ್ನಡ",
                "k-n": "ಕನ್ನಡ"
            };
            var sLanguageText = oLocaleMap[sLanguage] || "English";
            var oLangBtn = this.byId("id_languageBtn");
            if (oLangBtn) {
                oLangBtn.setText(sLanguageText);
            }
        },

        onLanguagePress: function (oEvent) {
            if (!this._oLanguagePopover) {
                this._oLanguagePopover = new sap.m.Popover({
                    title: this.getView().getModel("i18n").getResourceBundle().getText("Language"),
                    placement: sap.m.PlacementType.Bottom,
                    content: [
                        new sap.m.List({
                            items: [
                                new sap.m.StandardListItem({
                                    title: "English",
                                    type: "Active",
                                    press: this.onLanguageSelect.bind(this)
                                }),
                                new sap.m.StandardListItem({
                                    title: "ಕನ್ನಡ",
                                    type: "Active",
                                    press: this.onLanguageSelect.bind(this)
                                }),
                                new sap.m.StandardListItem({
                                    title: "हिन्दी",
                                    type: "Active",
                                    press: this.onLanguageSelect.bind(this)
                                })
                            ]
                        })
                    ]
                });
                this.getView().addDependent(this._oLanguagePopover);
            }
            this._oLanguagePopover.openBy(oEvent.getSource());
        },

        onLanguageSelect: function (oEvent) {
            var sLanguage = oEvent.getSource().getTitle();
            var oLocaleMap = {
                "English": "en",
                "ಕನ್ನಡ": "kn",
                "हिन्दी": "hi"
            };
            var sLocale = oLocaleMap[sLanguage];

            if (sLocale) {
                sap.ui.getCore().getConfiguration().setLanguage(sLocale);
                localStorage.setItem("selectedLanguage", sLocale);
                this.byId("id_languageBtn").setText(sLanguage);

                var oResourceModel = new sap.ui.model.resource.ResourceModel({
                    bundleName: "sap.ui.com.project1.i18n.i18n",
                    bundleLocale: sLocale
                });
                this.getView().setModel(oResourceModel, "i18n");
                this.getView().getModel("i18n").refresh(true);
                this.i18nModel = oResourceModel.getResourceBundle();
                this._syncDeactivateConsequenceText();
            }

            if (this._oLanguagePopover) {
                this._oLanguagePopover.close();
            }
        },

        /* ==================== PROFILE MENU ==================== */

        onPressProfileMenu: function (oEvent) {
            var oProfileModel = this.getView().getModel("profileData");
            if (oProfileModel && oProfileModel.getProperty("/isEditMode")) {
                this._closeProfileMenu();
                this.onEditSaveProfile();
                return;
            }

            var oAnchor = oEvent.getSource();
            if (this._oProfileMenuPopover) {
                this._oProfileMenuPopover.openBy(oAnchor);
                return;
            }

            this.loadFragment({
                name: "sap.ui.com.project1.fragment.ProfileMenu"
            }).then(function (oPopover) {
                this._oProfileMenuPopover = oPopover;
                this.getView().addDependent(oPopover);
                oPopover.openBy(oAnchor);
            }.bind(this));
        },

        _closeProfileMenu: function () {
            var oPopover = this._oProfileMenuPopover;
            if (oPopover && oPopover.isOpen()) {
                oPopover.close();
            }
        },

        onProfileMenuEdit: function () {
            var oProfileModel = this.getView().getModel("profileData");
            if (!oProfileModel || oProfileModel.getProperty("/isLoading")) {
                return;
            }
            this._closeProfileMenu();
            this.onEditSaveProfile();
        },

        onProfileMenuDeactivate: function () {
            this._closeProfileMenu();
            this.onDeactivateAccountPress();
        },

        onProfileMenuSupport: function () {
            this._closeProfileMenu();
            this.onSupportRequest();
        },

        onProfileMenuLogout: function () {
            this._closeProfileMenu();
            this.onlogout();
        },

        /* ==================== AVATAR ==================== */

        onPreviewProfilePhoto: function () {
            var oProfileModel = this.getView().getModel("profileData");
            var oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            var sPhoto = oProfileModel.getProperty("/photo");
            if (!sPhoto) {
                MessageToast.show(this.i18nModel.getText("noProfilePhotoAvailable"));
                return;
            }
            if (sPhoto.indexOf("data:image") !== 0) {
                sPhoto = "data:image/png;base64," + sPhoto;
            }

            if (oLoginModel) {
                oLoginModel.setProperty("/Photo", sPhoto);
            }
            oProfileModel.setProperty("/photo", sPhoto);

            if (!this._oProfilePreviewDialog) {
                this._oProfilePreviewImage = new sap.ui.core.HTML({
                    id: this.getView().createId("previewProfileImage"),
                    content: ""
                }).addStyleClass("previewPhotoContain");

                this._oProfilePreviewDialog = new sap.m.Dialog({
                    title: this.i18nModel.getText("profilePhoto"),
                    contentWidth: "auto",
                    contentHeight: "auto",
                    verticalScrolling: false,
                    content: this._oProfilePreviewImage,
                    beginButton: new sap.m.Button({
                        text: this.i18nModel.getText("close"),
                        press: function () {
                            this._oProfilePreviewDialog.close();
                        }.bind(this)
                    }).addStyleClass("myUnifiedBtn")
                }).addStyleClass("previewPhotoDialog");
                this.getView().addDependent(this._oProfilePreviewDialog);
            }

            this._oProfilePreviewDialog.setTitle(this.i18nModel.getText("profilePhoto"));
            var oBeginBtn = this._oProfilePreviewDialog.getBeginButton();
            if (oBeginBtn) {
                oBeginBtn.setText(this.i18nModel.getText("close"));
            }

            this._oProfilePreviewImage.setContent(
                "<img class='previewPhotoImg' src='" + sPhoto + "' alt='' />"
            );
            this._oProfilePreviewDialog.open();
        },

        onPressAvatarEdit: function (oEvent) {
            if (!this._oAvatarMenuPopover) {
                this._oAvatarMenuPopover = new sap.m.Popover({
                    showHeader: false,
                    placement: "Bottom",
                    contentWidth: "auto",
                    horizontalScrolling: false,
                    content: new sap.m.List({
                        showSeparators: "None",
                        mode: "None",
                        items: [
                            new sap.m.StandardListItem({
                                title: "{i18n>takePhoto}",
                                icon: "sap-icon://add-photo",
                                type: "Active",
                                press: this.onTakePhoto.bind(this)
                            }).addStyleClass("profileMenuTint"),
                            new sap.m.StandardListItem({
                                title: "{i18n>uploadFromGallery}",
                                icon: "sap-icon://image-viewer",
                                type: "Active",
                                press: this.onUploadPhoto.bind(this)
                            }).addStyleClass("profileMenuTint"),
                            new sap.m.StandardListItem({
                                title: "{i18n>removePhoto}",
                                icon: "sap-icon://delete",
                                type: "Active",
                                press: this.onRemovePhoto.bind(this)
                            }).addStyleClass("profileMenuTint")
                        ]
                    })
                }).addStyleClass("profileAvatarPopover");
                this.getView().addDependent(this._oAvatarMenuPopover);
            }
            this._oAvatarMenuPopover.openBy(oEvent.getSource());
        },

        _closeAvatarMenu: function () {
            var oPopover = this._oAvatarMenuPopover;
            if (oPopover && oPopover.isOpen()) {
                oPopover.close();
            }
        },

        onTakePhoto: function () {
            this._closeAvatarMenu();

            if (!this.oCameraDialog) {
                sap.ui.core.Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.SelfieCam",
                    controller: this
                }).then(function (oDialog) {
                    this.oCameraDialog = oDialog;
                    this.getView().addDependent(this.oCameraDialog);
                    this.oCameraDialog.attachAfterOpen(this._StartCamera.bind(this));
                    this.oCameraDialog.attachAfterClose(this._StopCamera.bind(this));
                    this.oCameraDialog.open();
                }.bind(this));
            } else {
                this.oCameraDialog.open();
            }
        },

        onUploadPhoto: function () {
            this._closeAvatarMenu();

            var oUploader = this.byId("id_fileUploaderAvatar1");
            if (!oUploader) {
                return;
            }

            setTimeout(function () {
                var oInput = oUploader.getFocusDomRef();
                if (!oInput) {
                    return;
                }
                oUploader.clear();
                oUploader.setValue("");
                oInput.value = "";
                oInput.accept = "image/*";
                oInput.capture = "";
                oInput.click();
            }, 200);
        },

        onAvatarFileSelected: async function (oEvent) {
            var oFile = oEvent.getParameter("files") && oEvent.getParameter("files")[0];
            if (!oFile) {
                return;
            }

            var MAX_SIZE_KB = 400;
            var iMaxSizeBytes = MAX_SIZE_KB * 1024;
            var bIsImage = oFile.type.indexOf("image/") === 0;
            var oProcessedFile = oFile;

            if (oFile.size > iMaxSizeBytes) {
                if (!bIsImage) {
                    MessageToast.show(this.i18nModel.getText("Pleaseuploadafileunder400KB"));
                    oEvent.getSource().clear();
                    return;
                }
                if (typeof imageCompression === "undefined") {
                    MessageToast.show(this.i18nModel.getText("Compressionlibrarynotavailable"));
                    oEvent.getSource().clear();
                    return;
                }

                var oAvatar = this.byId("id_profileAvatar");
                if (oAvatar) {
                    oAvatar.setBusy(true);
                }
                this.getBusyDialog();
                try {
                    oProcessedFile = await imageCompression(oFile, {
                        maxSizeMB: (MAX_SIZE_KB - 10) / 1024,
                        maxWidthOrHeight: 1920,
                        useWebWorker: true,
                        initialQuality: 0.95
                    });
                    if (oProcessedFile.size > iMaxSizeBytes) {
                        MessageToast.show(this.i18nModel.getText("fileCompressionFailed", [oFile.name]));
                        oEvent.getSource().clear();
                        return;
                    }
                } finally {
                    this.closeBusyDialog();
                    if (oAvatar) {
                        oAvatar.setBusy(false);
                    }
                }
            }

            var oReader = new FileReader();
            oReader.onload = async function (e) {
                var sFullDataURL = e.target.result;
                var sBase64 = sFullDataURL.split(",")[1];

                var oModel = this.getView().getModel("profileData");
                var oLoginModel = this.getOwnerComponent().getModel("LoginModel");
                oModel.setProperty("/photo", sFullDataURL);
                if (oLoginModel) {
                    oLoginModel.setProperty("/Photo", sFullDataURL);
                }
                await this.updateUserPhoto({
                    fileName: oProcessedFile.name || oFile.name,
                    fileType: oProcessedFile.type || oFile.type,
                    fileContent: sBase64
                });
            }.bind(this);
            oReader.readAsDataURL(oProcessedFile);
        },

        onRemovePhoto: async function () {
            this._closeAvatarMenu();

            var oModel = this.getView().getModel("profileData");
            var oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            var sInitials = oModel.getProperty("/initials");

            oModel.setProperty("/photo", "");
            oModel.setProperty("/initials", sInitials);

            if (oLoginModel) {
                oLoginModel.setProperty("/Photo", "");
            }
            await this.updateUserPhoto({
                fileName: "",
                fileType: "",
                fileContent: ""
            });
        },

        _StartCamera: function () {
            var oVideo = document.getElementById("video");
            if (!oVideo) {
                return;
            }

            if (!this.selfieSegmentation) {
                this.selfieSegmentation = new SelfieSegmentation({
                    locateFile: function (file) {
                        return "https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/" + file;
                    }
                });
                this.selfieSegmentation.setOptions({
                    modelSelection: 1
                });
                this.latestSegmentation = null;
                this.selfieSegmentation.onResults(function (results) {
                    this.latestSegmentation = results;
                }.bind(this));
            }

            this.camera = new Camera(oVideo, {
                onFrame: async function () {
                    await this.selfieSegmentation.send({
                        image: oVideo
                    });
                }.bind(this),
                width: 640,
                height: 640
            });
            this.camera.start();
        },

        _StopCamera: function () {
            if (this.camera) {
                this.camera.stop();
                this.camera = null;
            }
            if (this._cameraStream) {
                this._cameraStream.getTracks().forEach(function (track) {
                    track.stop();
                });
                this._cameraStream = null;
            }
            var oVideo = document.getElementById("video");
            if (oVideo) {
                oVideo.srcObject = null;
            }
        },

        IC_onCapturePress: function () {
            var oVideo = document.getElementById("video");
            if (!oVideo || !this.latestSegmentation) {
                return;
            }

            var oCanvas = document.createElement("canvas");
            var oContext = oCanvas.getContext("2d");
            var iFrameWidth = oVideo.videoWidth;
            var iFrameHeight = oVideo.videoHeight;
            var iSide = Math.min(iFrameWidth, iFrameHeight);
            var iSourceX = (iFrameWidth - iSide) / 2;
            var iSourceY = (iFrameHeight - iSide) / 2;

            oCanvas.width = iSide;
            oCanvas.height = iSide;

            oContext.fillStyle = "white";
            oContext.fillRect(0, 0, iSide, iSide);
            oContext.drawImage(oVideo, iSourceX, iSourceY, iSide, iSide, 0, 0, iSide, iSide);

            var oMask = this.latestSegmentation.segmentationMask;
            oContext.globalCompositeOperation = "destination-in";
            oContext.drawImage(oMask, iSourceX, iSourceY, iSide, iSide, 0, 0, iSide, iSide);
            oContext.globalCompositeOperation = "destination-over";
            oContext.fillStyle = "white";
            oContext.fillRect(0, 0, iSide, iSide);
            oContext.globalCompositeOperation = "source-over";

            var sBase64Image = oCanvas.toDataURL("image/png");
            var sMimeType = "image/png";
            var sImageName = "captured_image.png";
            var sRawBase64 = sBase64Image.replace("data:" + sMimeType + ";base64,", "");

            var oModel = this.getView().getModel("profileData");
            var oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            oModel.setProperty("/fileName", sImageName);
            oModel.setProperty("/fileType", sMimeType);
            oModel.setProperty("/fileContent", sRawBase64);
            oModel.setProperty("/photo", sBase64Image);
            if (oLoginModel) {
                oLoginModel.setProperty("/Photo", sBase64Image);
            }

            this.updateUserPhoto({
                fileName: sImageName,
                fileType: sMimeType,
                fileContent: sRawBase64
            });

            this._StopCamera();
            this.oCameraDialog.close();
        },

        IC_onPressCloseCameraDialog: function () {
            this._StopCamera();
            if (this.oCameraDialog) {
                this.oCameraDialog.close();
            }
        },

        updateUserPhoto: async function (oPhoto) {
            try {
                var sUserID = (this._oLoggedInUser && this._oLoggedInUser.UserID) || this._getLoggedInUserId();
                var oPayload = {
                    data: {
                        FileName: oPhoto.fileName,
                        FileType: oPhoto.fileType,
                        FileContent: oPhoto.fileContent
                    },
                    filters: {
                        UserID: sUserID
                    }
                };
                await this.ajaxUpdateWithJQuery("HM_Login", oPayload);
                if (this._oLoggedInUser) {
                    this._oLoggedInUser.FileContent = oPhoto.fileContent;
                    this._oLoggedInUser.Photo = "data:image/png;base64," + oPhoto.fileContent;
                }

                var oLoginModel = this.getOwnerComponent().getModel("LoginModel");
                if (oLoginModel) {
                    oLoginModel.setProperty("/Photo", oPhoto.fileContent ? "data:image/png;base64," + oPhoto.fileContent : "");
                    oLoginModel.setProperty("/FileContent", oPhoto.fileContent || "");
                }

                if (!oPhoto.fileContent) {
                    MessageToast.show(this.i18nModel.getText("profilephotoremovedsuccessfully"));
                } else {
                    MessageToast.show(this.i18nModel.getText("profilephotoupdatedsuccessfully"));
                }
            } catch (err) {
                console.error(err);
                MessageToast.show(this.i18nModel.getText("failedtoUpdateProfilePhoto"));
            }
        },

        /* ==================== EDIT PROFILE ==================== */

        onChangeSalutation: function (oEvent) {
            var oSalutation = oEvent.getSource();
            var sKey = oSalutation.getSelectedKey();
            var oGender = this.byId("id_gender1");

            if (!oGender) {
                return;
            }
            oGender.setSelectedKey("");
            oGender.setEnabled(true);

            if (sKey === "Mr.") {
                oGender.setSelectedKey("Male");
                oGender.setEnabled(false);
            } else if (sKey === "Ms." || sKey === "Mrs.") {
                oGender.setSelectedKey("Female");
                oGender.setEnabled(false);
            } else if (sKey === "Other.") {
                oGender.setSelectedKey("Other");
                oGender.setEnabled(false);
            }
            utils._LCstrictValidationSelect(oSalutation);
        },

        onNameInputLiveChange: function (oEvent) {
            utils._LCvalidateName(oEvent);
        },

        onEmailliveChange: function (oEvent) {
            utils._LCvalidateEmail(oEvent);
        },

        MPonAddressChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent.getSource(), "ID");
        },

        onChangeDOB: function (oEventOrControl) {
            var oDP = (typeof oEventOrControl.getSource === "function") ? oEventOrControl.getSource() : oEventOrControl;
            if (!oDP) {
                return false;
            }
            var v = oDP.getDateValue();
            if (!v) {
                oDP.setValueState("Error");
                oDP.setValueStateText(this.i18nModel.getText("dateofBirthisRequired"));
                return false;
            }

            var oToday = new Date();
            var iAge = oToday.getFullYear() - v.getFullYear();
            var iMonth = oToday.getMonth() - v.getMonth();
            if (iMonth < 0 || (iMonth === 0 && oToday.getDate() < v.getDate())) {
                iAge--;
            }
            if (iAge < 10 || iAge > 100) {
                oDP.setValueState("Error");
                oDP.setValueStateText(this.i18nModel.getText("agemustbebetween10and100years"));
                return false;
            }
            oDP.setValueState("None");

            var sDob = v.getFullYear() + "-" +
                String(v.getMonth() + 1).padStart(2, "0") + "-" +
                String(v.getDate()).padStart(2, "0");
            var oModel = this.getView().getModel("LoginMode");
            if (oModel) {
                oModel.setProperty("/DateOfBirth", sDob);
            }
            return true;
        },

        _applyCountryStateCityFilters: function () {
            var oModel = this.getView().getModel("profileData");
            if (!oModel) {
                return;
            }

            var oCountryCB = this.byId("id_country1");
            var oStateCB = this.byId("id_state1");
            var oSourceCB = this.byId("id_city1");
            if (!oCountryCB || !oStateCB || !oSourceCB) {
                return;
            }

            var sCountry = oModel.getProperty("/Country") || "";
            var sState = oModel.getProperty("/State") || "";
            var sSource = oModel.getProperty("/City") || "";

            oStateCB.getBinding("items")?.filter([]);
            oSourceCB.getBinding("items")?.filter([]);

            if (sCountry) {
                var oCountryModel = this.getView().getModel("CountryModel");
                var aCountryData = (oCountryModel && oCountryModel.getData()) || [];
                var oCountryObj = aCountryData.find(function (c) {
                    return c.countryName === sCountry;
                });
                if (oCountryObj) {
                    var sCountryCode = oCountryObj.code;
                    oStateCB.getBinding("items")?.filter([
                        new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
                    ]);
                    if (sState) {
                        oSourceCB.getBinding("items")?.filter([
                            new sap.ui.model.Filter("stateName", sap.ui.model.FilterOperator.EQ, sState),
                            new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
                        ]);
                    }
                }
            }

            oCountryCB.setValue(sCountry);
            oStateCB.setValue(sState);
            oSourceCB.setValue(sSource);
        },

        onCountrySelectionChange: function (oEvent) {
            var oCountry = oEvent.getSource();
            var oModel = this.getView().getModel("profileData");

            utils._LCvalidateMandatoryField(oEvent);

            var oStateCB = this.byId("id_state1");
            var oCityCB = this.byId("id_city1");
            var oSTD = this.byId("id_std1");
            var oMobile = this.byId("id_phone1");

            oCountry.setValueState("None");

            ["State", "City", "STDCode", "phone"].forEach(function (p) {
                oModel.setProperty("/" + p, "");
            });

            oStateCB?.setSelectedKey("");
            oCityCB?.setSelectedKey("");
            oCityCB?.setValue("");
            oSTD?.setValue("");
            oMobile?.setValue("");

            oStateCB?.getBinding("items")?.filter([]);
            oCityCB?.getBinding("items")?.filter([]);

            var oItem = oCountry.getSelectedItem();
            if (!oItem) {
                oModel.setProperty("/Country", "");
                return;
            }

            var sCountryName = oItem.getText();
            var sCountryCode = oItem.getAdditionalText()?.trim();
            oModel.setProperty("/Country", sCountryName);

            var oCountryModel = this.getOwnerComponent().getModel("CountryModel");
            var aCountries = (oCountryModel && oCountryModel.getData()) || [];
            var oCountryData = aCountries.find(function (c) {
                return c.countryName === sCountryName;
            });

            if (oCountryData && oCountryData.stdCode) {
                oModel.setProperty("/STDCode", oCountryData.stdCode);
                oSTD.setValue(oCountryData.stdCode);
                this._onProfileSTDChange();
            }

            if (sCountryCode) {
                oStateCB?.getBinding("items")?.filter([
                    new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
                ]);
            }
        },

        CC_onChangeState: function (oEvent) {
            var oStateCB = oEvent.getSource();
            var oModel = this.getView().getModel("profileData");
            var oItem = oStateCB.getSelectedItem();
            var sStateValue = (oStateCB.getValue() || "").trim();

            var oCityCB = this.byId("id_city1");
            var oCountryCB = this.byId("id_country1");

            oModel.setProperty("/City", "");
            oCityCB?.setSelectedKey("");
            oCityCB?.setValue("");
            oCityCB?.getBinding("items")?.filter([]);

            if (!sStateValue) {
                oModel.setProperty("/State", "");
                oStateCB.setValueState("Error");
                return;
            }

            var sStateName = oItem ? (oItem.getKey() || oItem.getText()) : sStateValue;
            oModel.setProperty("/State", sStateName);
            oStateCB.setValueState("None");

            if (!oItem) {
                return;
            }

            var sCountryCode = oCountryCB.getSelectedItem()?.getAdditionalText();
            oCityCB?.getBinding("items")?.filter([
                new sap.ui.model.Filter("stateName", sap.ui.model.FilterOperator.EQ, sStateName),
                new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
            ]);
        },

        _validateStateField: function () {
            var oStateCB = this.byId("id_state1");
            var oModel = this.getView().getModel("profileData");
            var oSelectedItem = oStateCB.getSelectedItem();
            var sValue = (oStateCB.getValue() || "").trim();

            if (!sValue) {
                oModel.setProperty("/State", "");
                oStateCB.setValueState("Error").focus();
                return false;
            }
            oModel.setProperty("/State", oSelectedItem?.getKey() || oSelectedItem?.getText() || sValue);
            oStateCB.setValueState("None");
            return true;
        },

        CC_onChangeCity: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);

            var oModel = this.getView().getModel("profileData");
            var oItem = oEvent.getSource().getSelectedItem();
            oEvent.getSource().setValueState("None");

            if (!oItem) {
                oModel.setProperty("/City", "");
                return;
            }
            oModel.setProperty("/City", oItem.getKey());
        },

        CC_onCityInputChange: function (oEvent) {
            var oCityCB = oEvent.getSource();
            var oModel = this.getView().getModel("profileData");
            var sValue = (oCityCB.getValue() || "").trim();

            if (!sValue) {
                oModel.setProperty("/City", "");
                oCityCB.setValueState("Error");
                return;
            }

            var oSelectedItem = oCityCB.getSelectedItem();
            if (oSelectedItem) {
                oModel.setProperty("/City", oSelectedItem.getKey() || oSelectedItem.getText());
            } else {
                oModel.setProperty("/City", sValue);
                oCityCB.setValue(sValue);
            }
            oCityCB.setValueState("None");
        },

        _validateCityField: function () {
            var oCityCB = this.byId("id_city1");
            if (!(oCityCB.getValue() || "").trim()) {
                oCityCB.setValueState("Error").focus();
                return false;
            }
            oCityCB.setValueState("None");
            return true;
        },

        _onProfileSTDChange: function () {
            var oSTD = this.byId("id_std1");
            var oMobile = this.byId("id_phone1");
            var sStd = oSTD.getValue();

            oMobile.setValue("");
            if (sStd === "+91") {
                oMobile.setMaxLength(10);
            } else {
                oMobile.setMaxLength(18);
            }
        },

        _validateProfileMobile: function () {
            var oSTD = this.byId("id_std1");
            var oMobile = this.byId("id_phone1");

            if (!utils._LCstrictValidationComboBox(oSTD, "ID")) {
                return false;
            }
            var sStdCode = (oSTD.getValue() || "").replace(/\s+/g, "");
            oMobile.setMaxLength(sStdCode === "+91" ? 10 : 18);
            return utils._LCvalidateISDmobile(oMobile, sStdCode);
        },

        MPonMobileLivechnage: function (oEvent) {
            var oInput = oEvent.getSource();
            var oSTD = this.byId("id_std1");
            var sStd1 = oSTD.getValue();

            if (sStd1 === "+91") {
                oInput.setMaxLength(10);
            } else {
                oInput.setMaxLength(18);
            }

            var sVal = oInput.getValue().replace(/\D/g, "");
            oInput.setValue(sVal);

            var sStdRaw = oSTD.getValue() || "";
            var sStd = sStdRaw.replace(/\s+/g, "").indexOf("+") === 0
                ? sStdRaw.replace(/\s+/g, "")
                : "+" + sStdRaw.replace(/\s+/g, "");

            if (sVal.length === 0) {
                oInput.setValueState("None");
                return;
            }
            if (!sStd) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                return;
            }
            if (!utils._LCvalidateISDmobile(oInput, sStd)) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("mobileNoValueState"));
            } else {
                oInput.setValueState("None");
            }
        },

        onEditSaveProfile: async function () {
            var oModel = this.getView().getModel("profileData");
            var oData = oModel.getData();
            var bEditMode = oModel.getProperty("/isEditMode");

            if (!bEditMode) {
                oModel.setProperty("/isEditMode", true);
                oModel.setProperty("/Country", oData.Country);
                this._oIdentitySnapshot = {
                    Salutation: oModel.getProperty("/Salutation") || "",
                    Name: oModel.getProperty("/name") || "",
                    DateOfBirth: oModel.getData().dob || "",
                    Gender: oModel.getProperty("/gender") || ""
                };
                if (oData.Salutation === "Dr.") {
                    this.byId("id_gender1").setEnabled(true);
                } else {
                    this.byId("id_gender1").setEnabled(false);
                }
                return;
            }

            var bValid = (
                utils._LCvalidateName(this.byId("id_Name1"), "ID") &&
                utils._LCvalidateEmail(this.byId("id_mail1"), "ID") &&
                this.onChangeDOB(this.byId("id_dob1"), "ID") &&
                utils._LCstrictValidationComboBox(this.byId("id_country1"), "ID") &&
                this._validateStateField() &&
                this._validateCityField() &&
                this._validateProfileMobile() &&
                utils._LCstrictValidationComboBox(this.byId("id_gender1"), "ID") &&
                utils._LCvalidateMandatoryField(this.byId("id_address1"), "ID")
            );

            if (!bValid) {
                MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                return;
            }

            var oCityCB = this.byId("id_city1");
            var oSelectedCityItem = oCityCB.getSelectedItem();
            if (oSelectedCityItem) {
                oModel.setProperty("/City", oSelectedCityItem.getKey() || oSelectedCityItem.getText());
            } else {
                oModel.setProperty("/City", (oCityCB.getValue() || "").trim());
            }

            var oPayload = {
                data: {
                    UserName: oModel.getProperty("/name"),
                    Salutation: oModel.getProperty("/Salutation"),
                    MobileNo: oModel.getProperty("/phone"),
                    EmailID: oModel.getProperty("/email"),
                    DateOfBirth: oModel.getData().dob ? oModel.getData().dob.split("/").reverse().join("-") : "",
                    Gender: oModel.getProperty("/gender"),
                    Address: oModel.getProperty("/address"),
                    City: oModel.getProperty("/City"),
                    State: oModel.getProperty("/State"),
                    Country: oModel.getProperty("/Country"),
                    STDCode: oModel.getProperty("/STDCode")
                },
                filters: {
                    UserID: oModel.getProperty("/UserID")
                }
            };

            try {
                this.getBusyDialog();
                await this.ajaxUpdateWithJQuery("HM_Login", oPayload);
                Object.assign(this._oLoggedInUser || (this._oLoggedInUser = {}), oPayload.data);
                var oLoginModel = this.getView().getModel("LoginModel");
                if (oLoginModel) {
                    oLoginModel.setProperty("/EmployeeName", oPayload.data.UserName);
                    oLoginModel.setProperty("/UserName", oPayload.data.UserName);
                    oLoginModel.setProperty("/Salutation", oPayload.data.Salutation);
                    oLoginModel.setProperty("/EmailID", oPayload.data.EmailID);
                    oLoginModel.setProperty("/MobileNo", oPayload.data.MobileNo);
                    oLoginModel.setProperty("/Gender", oPayload.data.Gender);
                    oLoginModel.setProperty("/Address", oPayload.data.Address);
                    oLoginModel.setProperty("/City", oPayload.data.City);
                    oLoginModel.setProperty("/State", oPayload.data.State);
                    oLoginModel.setProperty("/Country", oPayload.data.Country);
                    oLoginModel.setProperty("/STDCode", oPayload.data.STDCode);
                    oLoginModel.refresh(true);
                }

                var bMemberSyncFailed = false;
                if (this._hasIdentityFieldsChanged(oModel)) {
                    try {
                        await this._syncSelfMemberIdentity();
                        if (oModel.getProperty("/selectedTab") === "Members") {
                            await this._loadMembers();
                        }
                    } catch (oSyncError) {
                        bMemberSyncFailed = true;
                        console.warn("Self member identity sync failed:", oSyncError);
                    }
                }

                if (bMemberSyncFailed) {
                    MessageToast.show(this.i18nModel.getText("Profileupdatedbutmemberdetailscouldnotbesynced"));
                } else {
                    MessageToast.show(this.i18nModel.getText("profileUpdatedSuccessfully"));
                }
            } catch (err) {
                this.closeBusyDialog();
                MessageToast.show(this.i18nModel.getText("errorUpdatingProfile"));
            } finally {
                this.closeBusyDialog();
                oModel.setProperty("/isEditMode", false);
                oModel.refresh(true);
                this._oIdentitySnapshot = null;
            }
        },

        _hasIdentityFieldsChanged: function (oModel) {
            if (!this._oIdentitySnapshot) {
                return false;
            }
            var oCurrent = {
                Salutation: oModel.getProperty("/Salutation") || "",
                Name: oModel.getProperty("/name") || "",
                DateOfBirth: oModel.getData().dob || "",
                Gender: oModel.getProperty("/gender") || ""
            };
            return ["Salutation", "Name", "DateOfBirth", "Gender"].some(function (sField) {
                return String(oCurrent[sField] || "").trim() !== String(this._oIdentitySnapshot[sField] || "").trim();
            }.bind(this));
        },

        _syncSelfMemberIdentity: async function () {
            var oModel = this.getView().getModel("profileData");
            var sUserID = oModel.getProperty("/UserID") || "";
            if (!sUserID) {
                return;
            }

            var sSalutation = oModel.getProperty("/Salutation") || "";
            var sName = oModel.getProperty("/name") || "";
            var sDob = oModel.getData().dob || "";
            var sGender = oModel.getProperty("/gender") || "";

            var oSelfMember = (oModel.getProperty("/Members") || []).find(function (oMember) {
                return String(oMember.Relation || "").trim().toLowerCase() === "self";
            });

            if (!oSelfMember) {
                try {
                    var oResp = await this.ajaxReadWithJQuery("HM_Memberonly", {
                        UserID: sUserID
                    });
                    var aMemberData = Array.isArray(oResp && oResp.data) ? oResp.data : (oResp && oResp.data ? [oResp.data] : []);
                    oSelfMember = aMemberData.find(function (oMember) {
                        return String(oMember.Relation || "").trim().toLowerCase() === "self";
                    });
                } catch (oError) {
                    oSelfMember = null;
                }
            }

            var sMemberID = (oSelfMember && oSelfMember.MemberID) || sUserID;
            await this.ajaxUpdateWithJQuery("HM_MemberDocument", {
                data: [{
                    Members: [{
                        MemberID: sMemberID,
                        Salutation: sSalutation,
                        Name: sName,
                        DateOfBirth: sDob ? sDob.split("/").reverse().join("-") : "",
                        Gender: sGender,
                        Relation: "Self",
                        UserID: sUserID
                    }]
                }]
            });
        },

        /* ==================== DEACTIVATE / LOGOUT ==================== */

        // MyBookings-only consequence text. "Account credentials..." is shown
        // for every role. Admin + Vendor accounts additionally get the
        // property/services warning line.
        _syncDeactivateConsequenceText: function () {
            var oDeactivateModel = this.getView().getModel("deactivateModel");
            var oResourceModel = this.getView().getModel("i18n");
            var oBundle = (oResourceModel && oResourceModel.getResourceBundle)
                ? oResourceModel.getResourceBundle()
                : null;
            var oLoginModel = this.getView().getModel("LoginModel") ||
                this.getOwnerComponent().getModel("LoginModel") ||
                sap.ui.getCore().getModel("LoginModel");
            var sRole = oLoginModel ? oLoginModel.getProperty("/Role") : "";
            var sType = oLoginModel ? oLoginModel.getProperty("/Type") : "";
            var bVendor = (sRole === "Admin" && sType === "Vendor");
            var sText = "";
            var sVendor = "";
            var sInaccessible = "";
            if (oBundle && typeof oBundle.getText === "function") {
                sText = oBundle.getText("deactivateConsequenceDeletedShort") || "";
                sVendor = oBundle.getText("deactivateConsequenceDeletedVendor") || "";
                sInaccessible = oBundle.getText("deactivateConsequenceInaccessibleMyBookings") || "";
            }
            if (oDeactivateModel) {
                oDeactivateModel.setProperty("/consequenceDeleted", sText);
                oDeactivateModel.setProperty("/showVendorMessage", bVendor);
                oDeactivateModel.setProperty("/vendorMessage", bVendor ? sVendor : "");
                oDeactivateModel.setProperty("/consequenceInaccessible", sInaccessible);
            }
        },

        onDeactivateAccountPress: function () {
            var oDeactivateModel = this.getView().getModel("deactivateModel");
            if (oDeactivateModel) {
                oDeactivateModel.setProperty("/acknowledged", false);
            }
            this._syncDeactivateConsequenceText();

            if (!this._oDeactivateDialog) {
                Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.DeactivateAccount",
                    controller: this
                }).then(function (oDialog) {
                    this._oDeactivateDialog = oDialog;
                    oDialog.setModel(this.getView().getModel("deactivateModel"), "deactivateModel");
                    this.getView().addDependent(oDialog);
                    oDialog.open();
                }.bind(this));
                return;
            }

            this._oDeactivateDialog.open();
        },

        onDeactivateAccountCancel: function () {
            if (this._oDeactivateDialog) {
                this._oDeactivateDialog.close();
            }
        },

        onDeactivateAccountEscape: function (oEvent) {
            if (this._oDeactivateDialog) {
                this._oDeactivateDialog.close();
            }
            if (oEvent && typeof oEvent.preventDefault === "function") {
                oEvent.preventDefault();
            }
        },

        onDeactivateAccountAfterClose: function () {
            var oDeactivateModel = this.getView().getModel("deactivateModel");
            if (oDeactivateModel) {
                oDeactivateModel.setProperty("/acknowledged", false);
            }
        },

        onDeactivateAccountConfirm: async function () {
            if (this._bDeactivating) {
                return;
            }

            var oProfileModel = this.getView().getModel("profileData");
            var oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            var sUserID = (oProfileModel && oProfileModel.getProperty("/UserID")) ||
                (oLoginModel && oLoginModel.getProperty("/UserID")) || "";
            var sEmail = (oProfileModel && oProfileModel.getProperty("/email")) ||
                (oLoginModel && oLoginModel.getProperty("/EmailID")) || "";
            var sName = (oProfileModel && oProfileModel.getProperty("/name")) ||
                (oLoginModel && oLoginModel.getProperty("/UserName")) || "";

            if (!sUserID) {
                MessageToast.show(this.i18nModel.getText("deactivateAccountFailed"));
                return;
            }

            this._bDeactivating = true;
            this.getBusyDialog();

            try {
                await this.ajaxUpdateWithJQuery("HM_ActiveDeactive", {
                    data: {
                        UserName: sName || "",
                        EmailID: sEmail || "",
                        Role: (oProfileModel && oProfileModel.getProperty("/role")) || "",
                        Type: (oProfileModel && oProfileModel.getProperty("/type")) || "",
                        Status: "Inactive",
                        Password: ""
                    },
                    filters: {
                        UserID: sUserID
                    }
                });

                MessageBox.alert(this.i18nModel.getText("deactivateAccountSuccess"), {
                    title: this.i18nModel.getText("deactivateAccount"),
                    styleClass: "myUnifiedBtn",
                    onClose: function () {
                        if (this._oDeactivateDialog) {
                            this._oDeactivateDialog.close();
                        }
                        this._clearDeactivationState();
                        this.CommonLogoutFunction();
                    }.bind(this)
                });
            } catch (err) {
                console.error("Account deactivation failed", err);
                MessageToast.show(this.i18nModel.getText("deactivateAccountFailed"));
            } finally {
                this._bDeactivating = false;
                this.closeBusyDialog();
            }
        },

        _clearDeactivationState: function () {
            var oProfileModel = this.getView().getModel("profileData");
            if (oProfileModel) {
                oProfileModel.setData({});
            }
            sap.ui.getCore().setModel(null, "profileData");

            var oUserModel = this.getOwnerComponent().getModel("UserModel");
            if (oUserModel) {
                oUserModel.setData({});
            }

            var oUIModel = this.getOwnerComponent().getModel("UIModel");
            if (oUIModel) {
                oUIModel.setProperty("/isLoggedIn", false);
            }

            this._oLoggedInUser = {};
            try {
                sessionStorage.clear();
            } catch (e) {
                // Storage may be unavailable; nothing to clear.
            }
            localStorage.removeItem("lastActivity");
        },

        onlogout: function () {
            var oProfileModel = this.getView().getModel("profileData");
            if (oProfileModel) {
                oProfileModel.setData({});
                // Keep the mode flags defined: with setData({}) the bindings
                // evaluate to undefined and UI5 falls back to visible=true for
                // BOTH profile forms (display + edit).
                oProfileModel.setProperty("/isEditMode", false);
                oProfileModel.setProperty("/isLoading", false);
            }
            this._oLoggedInUser = {};
            var oUserModel = this.getOwnerComponent().getModel("UserModel");
            if (oUserModel) {
                oUserModel.setData({});
            }
            this._resetValidationStates();
            if (this.i18nModel) {
                MessageToast.show(this.i18nModel.getText("logoutSuccessful"));
            }
            this.CommonLogoutFunction();
        },

        _getLoggedInUser: function () {
            var oLoginModel = this.getView().getModel("LoginModel") || this.getOwnerComponent().getModel("LoginModel") || sap.ui.getCore().getModel("LoginModel");
            var oUserModel = this.getOwnerComponent().getModel("UserModel") || sap.ui.getCore().getModel("UserModel");
            var oUser = oLoginModel ? oLoginModel.getData() : {};
            var oFallbackUser = oUserModel ? oUserModel.getData() : {};

            return Object.assign({}, oFallbackUser, oUser);
        },

        _getLoggedInUserId: function () {
            var oUser = this._getLoggedInUser();

            return oUser.UserID || oUser.EmployeeID || "";
        },

        _clearCurrentSearch: function () {
            var oSearch = this.byId("idMyBookingsSearch");
            if (oSearch) {
                oSearch.setValue("");
            }
            this._filterCurrentTable([]);
        },

        _loadBookings: async function () {
            var oModel = this.getView().getModel("myBookings");
            var sUserID = this._getLoggedInUserId();

            if (!sUserID) {
                oModel.setProperty("/bookings", []);
                oModel.setProperty("/bookingCount", 0);
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("userDetailsNot"));
                return;
            }

            this.getBusyDialog();

            try {
                var oResponse = await this.ajaxReadWithJQuery("CustomerAndPayment", { UserID: sUserID });
                var aBookings = (oResponse && oResponse.BookingData) || [];
                var mBranchGSTData = await this._loadBookingBranchGSTData(aBookings);
                var aBookingData = aBookings.map(function (oBooking) {
                    return this._normalizeBookingData(oBooking, mBranchGSTData);
                }.bind(this));

                oModel.setProperty("/bookings", aBookingData);
                oModel.setProperty("/bookingCount", aBookingData.length);
                oModel.setProperty("/BranchCombo", this._prepareBranchComboData(aBookings));
                oModel.setProperty("/AsgnRoomNo", this._prepareAssignedRoomData(aBookings));
                oModel.setProperty("/hasAssignedBooking", aBookings.some(function (oBooking) {
                    return String(oBooking.Status || "").toLowerCase() === "assigned";
                }));
            } catch (err) {
                oModel.setProperty("/bookings", []);
                oModel.setProperty("/bookingCount", 0);
                oModel.setProperty("/BranchCombo", []);
                oModel.setProperty("/AsgnRoomNo", []);
                oModel.setProperty("/hasAssignedBooking", false);
                MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("unableLoadBooking"));
            } finally {
                this.closeBusyDialog();
            }
        },

        _loadMembers: async function (bKeepBusyOpen) {
            var oModel = this.getView().getModel("myBookings");
            var sUserID = this._getLoggedInUserId();

            if (!sUserID) {
                oModel.setProperty("/Members", []);
                oModel.setProperty("/memberCount", 0);
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("userDetailsNot"));
                return;
            }

            if (!bKeepBusyOpen) {
                this.getBusyDialog();
            }

            try {
                var oResponse = await this.ajaxReadWithJQuery("HM_Memberonly", { UserID: sUserID });
                var aMembers = this._normalizeMemberData(oResponse);

                oModel.setProperty("/Members", aMembers);
                oModel.setProperty("/memberCount", aMembers.length);

            } catch (err) {
                var aSelfMember = this._createSelfMemberRow(null);
                oModel.setProperty("/Members", aSelfMember ? [aSelfMember] : []);
                oModel.setProperty("/memberCount", aSelfMember ? 1 : 0);
                MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("unableLoadMember"));
            } finally {
                if (!bKeepBusyOpen) {
                    this.closeBusyDialog();
                }
            }
        },

        _loadPayments: async function () {
            var oModel = this.getView().getModel("myBookings");
            var sUserID = this._getLoggedInUserId();

            if (!sUserID) {
                oModel.setProperty("/Payments", []);
                oModel.setProperty("/paymentCount", 0);
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("userDetailsNot"));
                return;
            }

            this.getBusyDialog();

            try {
                var oResponse = await this.ajaxReadWithJQuery("HM_ManageInvoice", { UserID: sUserID });
                var aInvoiceData = Array.isArray(oResponse && oResponse.data) ? oResponse.data : ((oResponse && oResponse.data) ? [oResponse.data] : []);
                var aPayments = aInvoiceData.map(function (oInvoice) {
                    return {
                        BookingID: oInvoice.BookingID || oInvoice.BookingId || "",
                        CustomerName: oInvoice.CustomerName || "",
                        InvoiceDate: oInvoice.InvoiceDate || oInvoice.InvoiceDateString || "",
                        InvNo: oInvoice.InvNo || oInvoice.InvNumber || "",
                        TotalAmount: oInvoice.TotalAmount || oInvoice.GrandTotal || 0,
                        DueAmount: oInvoice.DueAmount || 0,
                        currency: oInvoice.Currency || oInvoice.currency || "",
                        PaymentGroup: oInvoice.Status || "Others"
                    };
                });

                oModel.setProperty("/Payments", aPayments);
                oModel.setProperty("/paymentCount", aPayments.length);
            } catch (err) {
                oModel.setProperty("/Payments", []);
                oModel.setProperty("/paymentCount", 0);
                MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("unableLoadPayments"));
            } finally {
                this.closeBusyDialog();
            }
        },

        onPressManageInvoice: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("myBookings");
            var oPayment = oContext && oContext.getObject();

            if (!oPayment || !oPayment.InvNo) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("invoiceNumberNot"));
                return;
            }

            this.getOwnerComponent().getRouter().navTo("RouteManageInvoiceDetails", {
                sPath: encodeURIComponent(oPayment.InvNo),
                dash: "MyBookings"
            });
        },

        _normalizeMemberData: function (oResponse) {
            var aMemberData = Array.isArray(oResponse && oResponse.data) ? oResponse.data : ((oResponse && oResponse.data) ? [oResponse.data] : []);
            var aMembers = aMemberData.map(function (oMember) {
                return this._createMemberRow(oMember);
            }.bind(this));
            var bHasSelf = aMembers.some(function (oMember) {
                return this._isSelfRelation(oMember.Relation);
            }.bind(this));
            var oSelfMember = bHasSelf ? null : this._createSelfMemberRow(aMemberData[0]);

            if (oSelfMember) {
                aMembers.unshift(oSelfMember);
            }

            return aMembers;
        },

        _createMemberRow: function (oMember) {
            var bSelf = this._isSelfRelation(oMember.Relation);
            var oUser = this._getLoggedInUser();
            return {
                Salutation: oMember.Salutation || "",
                Name: oMember.Name || "",
                DateOfBirth: oMember.DateOfBirth || "",
                Gender: oMember.Gender || "",
                Relation: this._normalizeRelation(oMember.Relation),
                BookingID: oMember.BookingID || "",
                MemberID: oMember.MemberID || "",
                UserID: oMember.UserID || "",
                STDCode: bSelf ? (oUser.STDCode || oMember.STDCode || "") : (oMember.STDCode || ""),
                MobileNo: bSelf ? (oUser.MobileNo || oMember.MobileNo || "") : (oMember.MobileNo || ""),
                Address: bSelf ? (oUser.Address || oMember.Address || "") : (oMember.Address || "")
            };
        },

        _createSelfMemberRow: function (oFallbackMember) {
            var oUser = this._getLoggedInUser();
            var sName = oUser.UserName || oUser.EmployeeName || oUser.name || (oFallbackMember && oFallbackMember.Name) || "";
            var sUserID = oUser.UserID || oUser.EmployeeID || "";

            if (!sName && !sUserID) {
                return null;
            }

            return {
                Salutation: oUser.Salutation || (oFallbackMember && oFallbackMember.Salutation) || "",
                Name: sName,
                DateOfBirth: oUser.DateofBirth || oUser.DateOfBirth || (oFallbackMember && oFallbackMember.DateOfBirth) || "",
                Gender: oUser.Gender || (oFallbackMember && oFallbackMember.Gender) || "",
                Relation: "Self",
                BookingID: oFallbackMember && oFallbackMember.BookingID || "",
                MemberID: oUser.MemberID || sUserID,
                UserID: sUserID,
                STDCode: oUser.STDCode || (oFallbackMember && oFallbackMember.STDCode) || "",
                MobileNo: oUser.MobileNo || (oFallbackMember && oFallbackMember.MobileNo) || "",
                Address: oUser.Address || (oFallbackMember && oFallbackMember.Address) || ""
            };
        },

        _bufferToBase64: function (aBytes) {
            var aByteArray = new Uint8Array(aBytes);
            var iChunkSize = 8192;
            var sBinary = "";

            // Chunked so large attachments do not overflow the call stack.
            for (var i = 0; i < aByteArray.length; i += iChunkSize) {
                sBinary += String.fromCharCode.apply(null, aByteArray.subarray(i, i + iChunkSize));
            }

            return btoa(sBinary);
        },

        _formatDisplayDate: function (sDate) {
            if (!sDate) {
                return "";
            }

            var oDate = new Date(sDate);
            if (isNaN(oDate.getTime())) {
                return "";
            }

            return oDate.toLocaleDateString("en-GB");
        },

        _getBookingGroup: function (oBooking) {
            var oToday = new Date();
            oToday.setHours(0, 0, 0, 0);

            var oStartDate = oBooking.StartDate ? new Date(oBooking.StartDate) : null;
            var oEndDate = oBooking.EndDate ? new Date(oBooking.EndDate) : null;

            if (oStartDate) {
                oStartDate.setHours(0, 0, 0, 0);
            }
            if (oEndDate) {
                oEndDate.setHours(0, 0, 0, 0);
            }

            if (oBooking.Status === "Cancelled") {
                return "Cancelled";
            }
            if (oBooking.Status === "Completed") {
                return "Completed";
            }
            if (oBooking.Status === "New" || oBooking.Status === "Assigned" || oBooking.Status === "Confirmed") {
                if (oStartDate && oEndDate && oStartDate <= oToday && oEndDate >= oToday) {
                    return "Ongoing";
                }
                if (oStartDate && oStartDate > oToday) {
                    return "Upcoming";
                }
            }
            if (oBooking.Status === "Rejected") {
                return "Rejected";
            }

            return "Others";
        },

        _loadBookingBranchGSTData: async function (aBookings) {
            var aBranchIDs = Array.from(new Set((aBookings || []).map(function (oBooking) {
                return String(oBooking.BranchCode || "").trim();
            }).filter(Boolean)));
            var aBranchResponses = await Promise.all(aBranchIDs.map(async function (sBranchID) {
                var oBranch = {};

                try {
                    var oResponse = await this.ajaxReadWithJQuery("HM_BranchData", {
                        BranchID: sBranchID
                    });
                    var aBranches = Array.isArray(oResponse && oResponse.data)
                        ? oResponse.data
                        : (oResponse && oResponse.data ? [oResponse.data] : []);
                    oBranch = aBranches.find(function (oBranchData) {
                        return oBranchData.BranchID === sBranchID;
                    }) || aBranches[0] || {};
                } catch (oError) {
                    console.error("Unable to load GST data for branch " + sBranchID, oError);
                }

                return [sBranchID, oBranch];
            }.bind(this)));

            return Object.fromEntries(aBranchResponses);
        },

        _calculateBookingAmount: function (oBooking, oBranchData) {
            var nGstValue = 0;
            var sGSTType = String(oBranchData && oBranchData.Type || "").trim().toUpperCase();
            var nBranchGSTValue = Number(oBranchData && oBranchData.Value || 0);

            if (sGSTType === "IGST") {
                nGstValue = nBranchGSTValue / 100;
            } else if (sGSTType === "CGST/SGST") {
                nGstValue = (nBranchGSTValue + nBranchGSTValue) / 100;
            }

            return (((Number(oBooking.TotalRoomprice || 0) + Number(oBooking.FacilityPrice || 0)) - Number(oBooking.Discount || 0)) * (1 + nGstValue)).toString();
        },

        _normalizeBookingData: function (oBooking, mBranchGSTData) {
            var sCustomerName = [
                oBooking.Salutation || "",
                oBooking.CustomerName || ""
            ].join(" ").trim();
            var sBranchCode = String(oBooking.BranchCode || "").trim();
            var oBranchData = mBranchGSTData && mBranchGSTData[sBranchCode] || {};

            return {
                bookingGroup: this._getBookingGroup(oBooking),
                customerName: sCustomerName,
                BookingID: oBooking.BookingID ? oBooking.BookingID.toString() : "",
                MemberID: oBooking.MemberID || "",
                BookingDate: this._formatDisplayDate(oBooking.BookingDate),
                BookingDateSort: oBooking.BookingDate ? new Date(oBooking.BookingDate).getTime() : 0,
                room: oBooking.BedType || oBooking.RoomName || oBooking.RoomNumber || oBooking.RoomNo || "",
                RoomNo: String(oBooking.RoomNo || "").trim(),
                amount: this._calculateBookingAmount(oBooking, oBranchData),
                currency: oBooking.Currency || "INR",
                status: oBooking.Status || oBooking.BookingStatus || "",
                BranchCode: sBranchCode,
                BranchName: oBranchData.Name || sBranchCode,
                PropertyType: String(oBranchData.PropertyType || "").trim(),
                GSTIN: oBranchData.GSTIN || "",
                GSTType: oBranchData.Type || "",
                GSTValue: oBranchData.Value || 0
            };
        },

        onTableSelect: async function (oEvent) {
            var sKey = oEvent ? oEvent.getParameter("key") : "Booking History";
            this.getView().getModel("myBookings").setProperty("/selectedTab", sKey);
            this._clearCurrentSearch();

            if (sKey === "Members") {
                await this._loadMembers();
            } else if (sKey === "Payment") {
                await this._loadPayments();
            } else if (sKey === "Complaints") {
                await this._loadComplaints();
            } else if (sKey === "Damage") {
                await this._loadDamage();
            } else if (sKey === "Raised Support") {
                await this._loadSupportTickets();
            } else {
                await this._loadBookings();
            }

            this._updateRowCount();
        },

        onTableUpdateFinished: function () {
            this._updateRowCount();
        },

        _getActiveTable: function (sSelectedTab) {
            if (sSelectedTab === "Members") {
                return this.byId("Id_MyBookingMemberTable");
            }
            if (sSelectedTab === "Payment") {
                return this.byId("Id_PaymentTable1");
            }
            if (sSelectedTab === "Complaints") {
                return this.byId("Id_MyBookingComplaintTable");
            }
            if (sSelectedTab === "Damage") {
                return this.byId("Id_MyBookingDamageTable");
            }
            if (sSelectedTab === "Raised Support") {
                return this.byId("Id_SupportTable");
            }
            return this.byId("Id_MyBookingTable");
        },

        _getCountPath: function (sSelectedTab) {
            if (sSelectedTab === "Members") {
                return "/memberCount";
            }
            if (sSelectedTab === "Payment") {
                return "/paymentCount";
            }
            if (sSelectedTab === "Complaints") {
                return "/complainCount";
            }
            if (sSelectedTab === "Damage") {
                return "/damageCount";
            }
            if (sSelectedTab === "Raised Support") {
                return "/supportCount";
            }
            return "/bookingCount";
        },

        _getSearchFilters: function (sSelectedTab, sQuery) {
            if (sSelectedTab === "Members") {
                return this._getMemberSearchFilters(sQuery);
            }
            if (sSelectedTab === "Payment") {
                return this._getPaymentSearchFilters(sQuery);
            }
            if (sSelectedTab === "Complaints") {
                return this._getComplaintSearchFilters(sQuery);
            }
            if (sSelectedTab === "Damage") {
                return this._getDamageSearchFilters(sQuery);
            }
            if (sSelectedTab === "Raised Support") {
                return this._getSupportSearchFilters(sQuery);
            }
            return this._getBookingSearchFilters(sQuery);
        },

        _updateRowCount: function () {
            var oModel = this.getView().getModel("myBookings");
            var sSelectedTab = oModel.getProperty("/selectedTab");
            var oTable = this._getActiveTable(sSelectedTab);
            var oBinding = oTable && oTable.getBinding("items");
            var iLength = oBinding ? oBinding.getLength() : 0;

            oModel.setProperty(this._getCountPath(sSelectedTab), iLength);
        },

        onGlobalSearch: function (oEvent) {
            var sQuery = (oEvent.getParameter("newValue") || "").toLowerCase();
            var oModel = this.getView().getModel("myBookings");
            var sSelectedTab = oModel.getProperty("/selectedTab");
            var oTable = this._getActiveTable(sSelectedTab);
            var oBinding = oTable && oTable.getBinding("items");
            var aFilters = [];

            if (!oBinding) {
                return;
            }

            if (sQuery) {
                aFilters = [new Filter({
                    filters: this._getSearchFilters(sSelectedTab, sQuery),
                    and: false
                })];
            }

            this._filterCurrentTable(aFilters);
            this._updateRowCount();
        },

        _filterCurrentTable: function (aFilters) {
            var oModel = this.getView().getModel("myBookings");
            var sSelectedTab = oModel.getProperty("/selectedTab");
            var oTable = this._getActiveTable(sSelectedTab);
            var oBinding = oTable && oTable.getBinding("items");

            if (oBinding) {
                oBinding.filter(aFilters || []);
            }
        },

        onRefresh: async function () {
            var sSelectedTab = this.getView().getModel("myBookings").getProperty("/selectedTab");

            if (sSelectedTab === "Members") {
                await this._loadMembers();
            } else if (sSelectedTab === "Payment") {
                await this._loadPayments();
            } else if (sSelectedTab === "Complaints") {
                await this._loadComplaints();
            } else if (sSelectedTab === "Damage") {
                await this._loadDamage();
            } else if (sSelectedTab === "Raised Support") {
                await this._loadSupportTickets();
            } else {
                await this._loadBookings();
            }

            this._updateRowCount();
        },

        _getBookingSearchFilters: function (sQuery) {
            return [
                new Filter("customerName", FilterOperator.Contains, sQuery),
                new Filter("BookingID", FilterOperator.Contains, sQuery),
                new Filter("BookingDate", FilterOperator.Contains, sQuery),
                new Filter("BranchName", FilterOperator.Contains, sQuery),
                new Filter("PropertyType", FilterOperator.Contains, sQuery),
                new Filter("room", FilterOperator.Contains, sQuery),
                new Filter("status", FilterOperator.Contains, sQuery),
                new Filter("amount", FilterOperator.Contains, sQuery),
                new Filter("currency", FilterOperator.Contains, sQuery)
            ];
        },

        _getMemberSearchFilters: function (sQuery) {
            // DocumentType is no longer part of the member list data, it is
            // fetched on demand, so it cannot be searched here.
            return [
                new Filter("Salutation", FilterOperator.Contains, sQuery),
                new Filter("Name", FilterOperator.Contains, sQuery),
                new Filter("Relation", FilterOperator.Contains, sQuery),
                new Filter("BookingID", FilterOperator.Contains, sQuery),
                new Filter("STDCode", FilterOperator.Contains, sQuery),
                new Filter("MobileNo", FilterOperator.Contains, sQuery),
                new Filter("Address", FilterOperator.Contains, sQuery)
            ];
        },

        _getPaymentSearchFilters: function (sQuery) {
            var fnAmountContains = function (vValue) {
                return String(vValue == null ? "" : vValue).toLowerCase().indexOf(sQuery) !== -1;
            };
            return [
                new Filter("BookingID", FilterOperator.Contains, sQuery),
                new Filter("CustomerName", FilterOperator.Contains, sQuery),
                new Filter("InvNo", FilterOperator.Contains, sQuery),
                new Filter("InvoiceDate", FilterOperator.Contains, sQuery),
                new Filter({ path: "TotalAmount", test: fnAmountContains }),
                new Filter({ path: "DueAmount", test: fnAmountContains }),
                new Filter("currency", FilterOperator.Contains, sQuery)
            ];
        },

        _getComplaintSearchFilters: function (sQuery) {
            return [
                new Filter("CustomerName", FilterOperator.Contains, sQuery),
                new Filter("BookingID", FilterOperator.Contains, sQuery),
                new Filter("ComplaintID", FilterOperator.Contains, sQuery),
                new Filter("ComplaintType", FilterOperator.Contains, sQuery),
                new Filter("BranchName", FilterOperator.Contains, sQuery),
                new Filter("RoomNo", FilterOperator.Contains, sQuery),
                new Filter("ComplaintDescription", FilterOperator.Contains, sQuery),
                new Filter("ComplaintStatus", FilterOperator.Contains, sQuery),
                new Filter("ComplaintRaisedDate", FilterOperator.Contains, sQuery),
                new Filter("ExpectedResolvedDate", FilterOperator.Contains, sQuery),
                new Filter("AssignedTo", FilterOperator.Contains, sQuery)
            ];
        },

        _getSupportSearchFilters: function (sQuery) {
            return [
                new Filter("TicketID", FilterOperator.Contains, sQuery),
                new Filter("IssueName", FilterOperator.Contains, sQuery),
                new Filter("IssueType", FilterOperator.Contains, sQuery),
                new Filter("IssueDescription", FilterOperator.Contains, sQuery),
                new Filter("RaisedBy", FilterOperator.Contains, sQuery),
                new Filter("Email", FilterOperator.Contains, sQuery),
                new Filter("CreatedDate", FilterOperator.Contains, sQuery),
                new Filter("ResolvedDate", FilterOperator.Contains, sQuery),
                new Filter("ResolvedDescription", FilterOperator.Contains, sQuery),
                new Filter("Status", FilterOperator.Contains, sQuery)
            ];
        },

        _getDamageSearchFilters: function (sQuery) {
            var fnValueContains = function (vValue) {
                return String(vValue == null ? "" : vValue).toLowerCase().indexOf(sQuery) !== -1;
            };
            return [
                new Filter("DamageID", FilterOperator.Contains, sQuery),
                new Filter("BookingID", FilterOperator.Contains, sQuery),
                new Filter("CustomerName", FilterOperator.Contains, sQuery),
                new Filter("BranchName", FilterOperator.Contains, sQuery),
                new Filter("RoomNo", FilterOperator.Contains, sQuery),
                new Filter("ItemName", FilterOperator.Contains, sQuery),
                new Filter("Type", FilterOperator.Contains, sQuery),
                new Filter("Description", FilterOperator.Contains, sQuery),
                new Filter({ path: "Quantity", test: fnValueContains }),
                new Filter({ path: "Cost", test: fnValueContains }),
                new Filter({ path: "RecoverCost", test: fnValueContains }),
                new Filter("Status", FilterOperator.Contains, sQuery)
            ];
        },

        onPressBookingRow: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("myBookings");
            var oBookingData = oContext && oContext.getObject();

            if (!oBookingData || !oBookingData.BookingID) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("bookingidNotFound"));
                return;
            }

            this.getOwnerComponent().getRouter().navTo("RouteEditBooking", {
                BookingID: encodeURIComponent(btoa(oBookingData.BookingID.toString())),
                query: {
                    FromMyBookings: "true"
                }
            });
        },

        onViewMemberDocument: async function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("myBookings");
            var oMember = oContext && oContext.getObject();

            if (!oMember || !oMember.MemberID) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("Nodocumentavailable"));
                return;
            }

            // The member list is loaded without attachments, so the document
            // of this row is fetched here, on demand, strictly by its MemberID.
            var oDoc = {};

            this.getBusyDialog();
            try {
                oDoc = await this._fetchMemberDocument(oMember.MemberID);
            } catch (err) {
                MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("Nodocumentavailable"));
                return;
            } finally {
                this.closeBusyDialog();
            }

            if (!oDoc || !oDoc.Attachment) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("Nodocumentavailable"));
                return;
            }

            this._previewDocument(oDoc);
        },

        onPressAddMember: function () {
            this._ensureMemberDialog();
            this._mode = "CREATE";
            this.getView().getModel("viewModel").setProperty("/mode", "CREATE");

            var sUserID = this._getLoggedInUserId();
            var oNewMember = {
                MemberID: this._generateMemberID(),
                UserID: sUserID,
                Salutation: "",
                Name: "",
                Relation: "",
                Gender: "",
                DateOfBirth: "",
                STDCode: "",
                MobileNo: "",
                Address: "",
                DocumentType: "",
                DocumentName: "",
                Document: "",
                File: "",
                FileType: "",
                DocumentFile: null
            };

            this.getView().setModel(new JSONModel(oNewMember), "Member");
            this._existingFileData = null;
            this._selectedFile = null;
            this._resetMemberDialogControls();
            this.UD_Dialog.open();
        },

        onEditMemberFromDialog: async function (oEvent) {
            this._ensureMemberDialog();
            this._mode = "UPDATE";
            this.getView().getModel("viewModel").setProperty("/mode", "UPDATE");

            var oContext = oEvent.getSource().getBindingContext("myBookings");
            var oData = oContext && oContext.getObject();

            if (!oData) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("memberDetailsNot"));
                return;
            }

            // The table row may not carry UserID, fall back to the profile.
            var sEditUserID = oData.UserID || this._getLoggedInUserId() || "";

            // The member list is loaded without attachments, so the document
            // is fetched here, on demand, to keep UPDATE payloads intact.
            var oDoc = {};

            this.getBusyDialog();
            try {
                oDoc = await this._fetchMemberDocument(oData.MemberID);
            } catch (err) {
                MessageToast.show(this.getI18nText("BK_unableLoadMember"));
                return;
            } finally {
                this.closeBusyDialog();
            }

            // A saved document record without actual file content (e.g. left
            // over from a previously rejected oversized upload) must not
            // pre-select the document type or show a file name. The dialog
            // opens as "no document" so a valid file can be uploaded.
            var bHasDocContent = !!(oDoc.Attachment || oDoc.File);
            var sDocType = bHasDocContent ? (oDoc.DocumentType || "") : "";
            var sDocName = bHasDocContent ? (oDoc.FileName || "") : "";
            var sDocFileType = bHasDocContent ? (oDoc.FileType || "") : "";
            var sDocContent = oDoc.Attachment || oDoc.File || "";

            this._existingFileData = {
                UserID: sEditUserID,
                DocumentType: sDocType
            };

            // Self row contact fields come from the logged-in user
            // (HM_Login / LoginModel), same source as the profile section.
            var bSelf = this._isSelfRelation(oData.Relation);
            var oLoginUser = this._getLoggedInUser();
            var sSTDCode = bSelf ? (oLoginUser.STDCode || oData.STDCode || "") : (oData.STDCode || "");
            var sMobileNo = bSelf ? (oLoginUser.MobileNo || oData.MobileNo || "") : (oData.MobileNo || "");
            var sAddress = bSelf ? (oLoginUser.Address || oData.Address || "") : (oData.Address || "");

            this.getView().setModel(new JSONModel({
                MemberID: oData.MemberID || "",
                UserID: sEditUserID,
                Salutation: oData.Salutation || "",
                Name: oData.Name || "",
                Relation: this._normalizeRelation(oData.Relation),
                Gender: oData.Gender || "",
                DateOfBirth: this._formatDateForDialog(oData.DateOfBirth),
                STDCode: sSTDCode,
                MobileNo: sMobileNo,
                Address: sAddress,
                DocumentType: sDocType,
                DocumentName: sDocName,
                Document: sDocContent,
                File: sDocContent,
                FileType: sDocFileType,
                DocumentFile: null
            }), "Member");

            this._resetMemberDialogControls(Object.assign({}, oData, {
                STDCode: sSTDCode,
                MobileNo: sMobileNo,
                Address: sAddress,
                DocumentType: sDocType,
                FileName: sDocName
            }));
            this.UD_Dialog.open();
        },

        _ensureMemberDialog: function () {
            if (!this.UD_Dialog) {
                // Prefix the fragment id with the view id so the shared
                // Memberedit fragment gets its own global ids per controller.
                // Without a prefix, the second controller to instantiate it
                // collides on the fragment's static ids (e.g. "sds12") and the
                // sync factory returns an empty content array instead of a Dialog.
                this.UD_Dialog = sap.ui.xmlfragment(
                    this._getMemberDialogFragmentId(),
                    "sap.ui.com.project1.fragment.Memberedit",
                    this
                );
                this.getView().addDependent(this.UD_Dialog);
            }
        },

        _getMemberDialogFragmentId: function () {
            return this.getView().createId("MembereditDialog");
        },

        _getMemberDialogControl: function (sLocalId) {
            return sap.ui.getCore().byId(this._getMemberDialogFragmentId() + "--" + sLocalId);
        },

        _resetMemberDialogControls: function (oData) {
            var mValues = oData || {};
            var aIds = ["idSelect", "MM_id_MemberName", "MemberDOB", "MemberGenderCombo", "MemberRelationCombo", "idDocumentType", "MM_id_FileUploader", "MemberSTDCode", "MemberMobileNo", "MemberAddress"];

            aIds.forEach(function (sId) {
                var oControl = this._getMemberDialogControl(sId);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                }
            }.bind(this));

            this._setCoreControlValue("idSelect", mValues.Salutation || "");
            this._setCoreControlValue("MM_id_MemberName", mValues.Name || "");
            this._setCoreControlValue("MemberDOB", this._formatDateForDialog(mValues.DateOfBirth));
            this._setCoreControlValue("MemberGenderCombo", mValues.Gender || "");
            this._setCoreControlValue("MemberRelationCombo", this._normalizeRelation(mValues.Relation));
            this._setCoreControlValue("idDocumentType", mValues.DocumentType || "");
            this._setCoreControlValue("MM_id_FileUploader", mValues.FileName || "");
            this._setCoreControlValue("MemberSTDCode", mValues.STDCode || "");
            this._setCoreControlValue("MemberMobileNo", mValues.MobileNo || "");
            this._setCoreControlValue("MemberAddress", mValues.Address || "");

            var oMobile = this._getMemberDialogControl("MemberMobileNo");
            if (oMobile) {
                oMobile.setMaxLength((mValues.STDCode || "") === "+91" ? 10 : 18);
            }
        },

        _setCoreControlValue: function (sId, sValue) {
            var oControl = this._getMemberDialogControl(sId);
            if (!oControl) {
                return;
            }
            if (oControl.setSelectedKey) {
                oControl.setSelectedKey(sValue || "");
            }
            if (oControl.setValue) {
                oControl.setValue(sValue || "");
            }
        },

        _formatDateForDialog: function (sDate) {
            if (!sDate) {
                return "";
            }
            if (String(sDate).indexOf("-") > -1) {
                return String(sDate).split("-").reverse().join("/");
            }
            return sDate;
        },

        _isSelfRelation: function (sRelation) {
            return String(sRelation || "").toUpperCase() === "SELF";
        },

        _normalizeRelation: function (sRelation) {
            return this._isSelfRelation(sRelation) ? "Self" : (sRelation || "");
        },

        onCloseDialog: function () {
            if (this.UD_Dialog) {
                this.UD_Dialog.close();
            }
        },

        onNewMemberSalutationChange: function (oEvent) {
            var oSalutation = oEvent.getSource();
            var sKey = oSalutation.getSelectedKey();
            var oGender = this._getMemberDialogControl("MemberGenderCombo");

            oSalutation.setValueState("None");
            if (!oGender) {
                return;
            }

            oGender.setSelectedKey("");
            oGender.setEnabled(true);

            if (sKey === "Mr.") {
                oGender.setSelectedKey("Male");
                oGender.setEnabled(false);
            } else if (sKey === "Ms." || sKey === "Mrs.") {
                oGender.setSelectedKey("Female");
                oGender.setEnabled(false);
            }

            utils._LCstrictValidationSelect(oSalutation);
        },

        onNewMemberNameChange: function (oEvent) {
            return utils._LCvalidateName(oEvent);
        },

        onNewMemberDOBChange: function (oEvent) {
            return utils._LCvalidateDate(oEvent);
        },

        onNewMemberGenderChange: function (oEvent) {
            return utils._LCstrictValidationComboBox(oEvent);
        },

        onNewMemberRelationChange: function (oEvent) {
            return utils._LCstrictValidationComboBox(oEvent);
        },

        /**
         * Validates the contact fields of the member dialog when saving.
         * STD code / mobile are optional, but a value must match the same
         * rules used by the admin signup form. Address is mandatory.
         */
        _validateMemberContactFields: function () {
            var oSTD = this._getMemberDialogControl("MemberSTDCode");
            var oMobile = this._getMemberDialogControl("MemberMobileNo");
            var oAddress = this._getMemberDialogControl("MemberAddress");
            var sSTD = String((oSTD && oSTD.getValue()) || "").trim();
            var sMobile = String((oMobile && oMobile.getValue()) || "").replace(/\D/g, "");
            var sRelation = this.getView().getModel("Member") && this.getView().getModel("Member").getProperty("/Relation");
            var bValid = true;

            // Self fields are pre-filled from HM_Login and disabled, so there
            // is nothing the user can correct here.
            if (this._isSelfRelation(sRelation)) {
                if (oSTD) oSTD.setValueState("None");
                if (oMobile) oMobile.setValueState("None");
                if (oAddress) oAddress.setValueState("None");
                return true;
            }

            if (oSTD) {
                if (sSTD && !/^\+[1-9][0-9]{0,8}$/.test(sSTD)) {
                    oSTD.setValueState("Error");
                    oSTD.setValueStateText(this.getI18nText("STDPlusicon"));
                    bValid = false;
                } else {
                    oSTD.setValueState("None");
                }
            }

            if (oMobile) {
                oMobile.setValue(sMobile);
                // STD code and mobile number form a pair: both filled or both empty.
                if (!sSTD && !sMobile) {
                    oMobile.setValueState("None");
                } else if (!sSTD && sMobile) {
                    if (oSTD) {
                        oSTD.setValueState("Error");
                        oSTD.setValueStateText(this.getI18nText("selectISDCodeFirst"));
                    }
                    oMobile.setValueState("Error");
                    oMobile.setValueStateText(this.getI18nText("selectISDCodeFirst"));
                    bValid = false;
                } else if (sSTD && !sMobile) {
                    oMobile.setValueState("Error");
                    oMobile.setValueStateText(this.getI18nText("enterContactNumber"));
                    bValid = false;
                } else if (!/^\+[1-9][0-9]{0,8}$/.test(sSTD)) {
                    oMobile.setValueState("Error");
                    oMobile.setValueStateText(this.getI18nText("selectISDCodeFirst"));
                    bValid = false;
                } else {
                    var bMobileValid = utils._LCvalidateISDmobile(oMobile, sSTD);
                    oMobile.setValueStateText(this.getI18nText(
                        sSTD === "+91" ? "MSmobileNoValueStateIN" : "MSmobileNoValueStateINT"
                    ));
                    if (!bMobileValid) {
                        oMobile.setValueState("Error");
                        bValid = false;
                    }
                }
            }

            if (oAddress) {
                var sAddress = String(oAddress.getValue() || "").trim();
                if (!sAddress) {
                    oAddress.setValueState("Error");
                    oAddress.setValueStateText(this.getI18nText("vrErrAddress"));
                    bValid = false;
                } else {
                    oAddress.setValueState("None");
                }
            }

            return bValid;
        },

        onMemberSTDChange: function (oEvent) {
            var oSTD = oEvent.getSource();
            var oMobile = this._getMemberDialogControl("MemberMobileNo");
            var sValue = String(oSTD.getValue() || "").trim().slice(0, 10);
            var bValidSTD = !sValue || /^\+[1-9][0-9]{0,8}$/.test(sValue);
            oSTD.setValue(sValue);
            this.getView().getModel("Member").setProperty("/STDCode", sValue);

            if (!sValue) {
                oSTD.setValueState("None");
            } else if (!bValidSTD) {
                oSTD.setValueState("Error");
                oSTD.setValueStateText(this.getI18nText("STDPlusicon"));
            } else {
                oSTD.setValueState("None");
            }

            if (oMobile) {
                var bIndia = sValue === "+91";
                oMobile.setMaxLength(bIndia ? 10 : 18);
                // Re-check an already entered number against the new STD code.
                var sMobile = String(oMobile.getValue() || "").replace(/\D/g, "");
                if (sMobile) {
                    oMobile.setValue(sMobile);
                    if (!sValue) {
                        oMobile.setValueState("Error");
                        oMobile.setValueStateText(this.getI18nText("selectISDCodeFirst"));
                    } else if (!bValidSTD) {
                        oMobile.setValueState("Error");
                        oMobile.setValueStateText(this.getI18nText("selectISDCodeFirst"));
                    } else if (!utils._LCvalidateISDmobile(oMobile, sValue)) {
                        oMobile.setValueStateText(this.getI18nText(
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
            var oInput = oEvent.getSource();
            var sSTD = String((this.getView().getModel("Member").getProperty("/STDCode")) || "").trim();
            var sValue = String(oInput.getValue() || "").replace(/\D/g, "");
            oInput.setValue(sValue);

            if (!sValue) {
                oInput.setValueState("None");
                // Clearing the mobile also resolves the "select STD first" error
                // when the STD field is empty (both empty is a valid pair).
                var oSTDControl = this._getMemberDialogControl("MemberSTDCode");
                if (oSTDControl && !String(oSTDControl.getValue() || "").trim()) {
                    oSTDControl.setValueState("None");
                }
                return;
            }
            if (!/^\+[1-9][0-9]{0,8}$/.test(sSTD)) {
                var oSTD = this._getMemberDialogControl("MemberSTDCode");
                if (oSTD) {
                    oSTD.setValueState("Error");
                    oSTD.setValueStateText(this.getI18nText("selectISDCodeFirst"));
                }
                oInput.setValueState("Error");
                oInput.setValueStateText(this.getI18nText("selectISDCodeFirst"));
                return;
            }
            var oSTD = this._getMemberDialogControl("MemberSTDCode");
            if (oSTD) {
                oSTD.setValueState("None");
            }
            var bValid = utils._LCvalidateISDmobile(oInput, sSTD);
            oInput.setValueStateText(this.getI18nText(
                sSTD === "+91" ? "MSmobileNoValueStateIN" : "MSmobileNoValueStateINT"
            ));
            if (!bValid) {
                oInput.setValueState("Error");
            }
        },

        onMemberAddressChange: function (oEvent) {
            var oInput = oEvent.getSource();
            this.getView().getModel("Member").setProperty("/Address", oInput.getValue() || "");
            oInput.setValueState("None");
        },

        onNewMemberDocumentTypeChange: function (oEvent) {
            var oComboBox = oEvent.getSource();
            var sValue = String(oComboBox.getValue() || "").trim();

            // Drop any previous "file missing" error on the uploader,
            // savepress re-evaluates it.
            var oFileUploader = this._getMemberDialogControl("MM_id_FileUploader");

            if (oFileUploader) {
                oFileUploader.setValueState("None");
            }

            if (!sValue) {
                oComboBox.setSelectedKey("");
                oComboBox.setValue("");
                oComboBox.setValueState("None");
                return true;
            }

            var bValid = utils._LCstrictValidationComboBox(oComboBox, "ID");

            if (bValid) {
                // The attached file is named after the document type
                // (see onFacilityFileChange). Read the key from the control
                // rather than the model, because selectionChange can fire
                // before the two-way binding has updated it.
                var sNewDocType = String(oComboBox.getSelectedKey() || "").trim();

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
         * @param {string} [sDocType] document type to use; falls back to the
         *                            value stored in the "Member" model
         */
        _syncMemberDocumentName: function (sDocType) {
            var oModel = this.getView().getModel("Member");

            if (!oModel) {
                return;
            }

            var sCurrentName = String(oModel.getProperty("/DocumentName") || "").trim();
            var sNewDocType = sDocType || String(oModel.getProperty("/DocumentType") || "").trim();

            if (!sCurrentName || !sNewDocType || sCurrentName === "Compressing...") {
                return;
            }

            var sExt = sCurrentName.indexOf(".") > -1 ? sCurrentName.split(".").pop().toLowerCase() : "";
            var sNewName = sNewDocType.toLowerCase().replace(/[^a-z0-9]/g, "_");

            if (sExt) {
                sNewName += "." + sExt;
            }

            if (sNewName === sCurrentName) {
                return;
            }

            oModel.setProperty("/DocumentName", sNewName);
            oModel.refresh(true);
        },

        onFacilityFileChange: async function (oEvent) {
            var oFileUploader = oEvent.getSource();
            var oModel = this.getView().getModel("Member");
            var oFile = oEvent.getParameter("files") && oEvent.getParameter("files")[0];
            var sDocType = oModel.getProperty("/DocumentType");
            var oProcessedFile;
            var nMaxSizeKB = 400;
            var nMaxSizeBytes = nMaxSizeKB * 1024;
            var bIsImage;
            var sExt;

            if (!oFile) {
                return;
            }
            if (!sDocType) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("pleaseSelectDocumentTypeFirst"));
                oFileUploader.clear();
                return;
            }

            sExt = oFile.name && oFile.name.indexOf(".") > -1 ? oFile.name.split(".").pop().toLowerCase() : "";
            if (["jpg", "jpeg", "png", "webp", "pdf"].indexOf(sExt) < 0) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("OnlyPDFJPGJPEGPNGWEBPallowed"));
                oFileUploader.clear();
                return;
            }

            oProcessedFile = oFile;
            bIsImage = ["jpg", "jpeg", "png", "webp"].indexOf(sExt) >= 0;

            // Non-compressible files (e.g. PDF) over the limit are rejected
            // BEFORE any model state is touched, so an existing document in
            // UPDATE mode is never lost to a rejected upload.
            if (oFile.size > nMaxSizeBytes && !bIsImage) {
                this._selectedFile = null;
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("uploadFileUnder"));
                oFileUploader.clear();
                return;
            }

            // Snapshot the current document data: the compression path
            // overwrites it, and every failed upload must restore it.
            var oPreviousDocData = {
                DocumentName: String(oModel.getProperty("/DocumentName") || ""),
                Document: oModel.getProperty("/Document") || "",
                File: oModel.getProperty("/File") || "",
                FileType: oModel.getProperty("/FileType") || ""
            };

            try {
                if (oFile.size > nMaxSizeBytes && bIsImage) {
                    if (typeof imageCompression === "undefined") {
                        throw new Error("Compression library missing");
                    }

                    oModel.setProperty("/DocumentName", "Compressing...");
                    oModel.setProperty("/Document", "");
                    oModel.setProperty("/File", "");
                    oModel.setProperty("/FileType", "");
                    oModel.setProperty("/ProcessingActive", true);
                    oModel.refresh(true);

                    this.getBusyDialog();
                    oProcessedFile = await imageCompression(oFile, {
                        maxSizeMB: (nMaxSizeKB - 10) / 1024,
                        maxWidthOrHeight: 1920,
                        useWebWorker: true,
                        initialQuality: 0.95
                    });
                    this.closeBusyDialog();

                    if (oProcessedFile.size > nMaxSizeBytes) {
                        this._restoreMemberDocumentData(oPreviousDocData);
                        MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("fileCompressionFailed", [oFile.name]));
                        oFileUploader.clear();
                        return;
                    }
                }
            } catch (oError) {
                this.closeBusyDialog();
                this._restoreMemberDocumentData(oPreviousDocData);
                MessageBox.error(oError.message || this.getView().getModel("i18n").getResourceBundle().getText("compressionFailedTry"));
                oFileUploader.clear();
                return;
            }

            oModel.setProperty("/ProcessingActive", true);
            var oReader = new FileReader();
            oReader.onload = function () {
                var sBase64 = String(oReader.result || "").split(",")[1] || "";
                var sNewName = sDocType.toLowerCase().replace(/[^a-z0-9]/g, "_") + "." + sExt;

                oModel.setProperty("/DocumentName", sNewName);
                oModel.setProperty("/DocumentFile", oProcessedFile);
                oModel.setProperty("/Document", sBase64);
                oModel.setProperty("/File", sBase64);
                oModel.setProperty("/FileType", oProcessedFile.type || oFile.type || "");
                oModel.setProperty("/ProcessingActive", false);
                oModel.refresh(true);
                oFileUploader.setValueState("None");
                oFileUploader.clear();
            };
            oReader.onerror = function () {
                this._restoreMemberDocumentData(oPreviousDocData);
                MessageBox.error(this.getView().getModel("i18n").getResourceBundle().getText("unableReadSelected"));
                oFileUploader.clear();
            }.bind(this);
            oReader.readAsDataURL(oProcessedFile);
        },

        /**
         * Restores the member dialog's document fields after a failed upload
         * (rejected size / failed compression / read error). The compression
         * path wipes them, so without a restore an edit-mode save would
         * silently persist an empty document over the member's existing one.
         */
        _restoreMemberDocumentData: function (oPreviousDocData) {
            var oModel = this.getView().getModel("Member");
            if (!oModel || !oPreviousDocData) {
                return;
            }

            oModel.setProperty("/DocumentName", oPreviousDocData.DocumentName || "");
            oModel.setProperty("/Document", oPreviousDocData.Document || "");
            oModel.setProperty("/File", oPreviousDocData.File || "");
            oModel.setProperty("/FileType", oPreviousDocData.FileType || "");
            oModel.setProperty("/ProcessingActive", false);
            oModel.refresh(true);
        },

        onMemberFileSizeExceed: function (oEvent) {
            MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("fileExceeds400KB", [oEvent.getParameter("fileName") || "File"]));
            oEvent.getSource().clear();
        },

        onDeleteMemberDocument: function () {
            var oModel = this.getView().getModel("Member");
            oModel.setProperty("/DocumentName", "");
            oModel.setProperty("/DocumentFile", null);
            oModel.setProperty("/Document", "");
            oModel.setProperty("/File", "");
            oModel.setProperty("/FileType", "");
            oModel.setProperty("/DocumentType", "");
            oModel.refresh(true);

            var oFileUploader = this._getMemberDialogControl("MM_id_FileUploader");
            if (oFileUploader) {
                oFileUploader.clear();
                oFileUploader.setValueState("None");
            }

            this._selectedFile = null;
        },

        onPreviewMemberDocument: function () {
            this._previewDocument(this.getView().getModel("Member").getData());
        },

        /**
         * Validates the document block of the member dialog.
         * Rule: if a File Type is selected in the ComboBox, an actual file
         * must be present (freshly uploaded or already attached in UPDATE mode).
         * Works for both CREATE and UPDATE flows.
         *
         * @param {object} oMember data of the "Member" model
         * @returns {boolean} true when valid, false when execution must stop
         */
        _validateMemberDocument: function (oMember) {
            var oFileUploader = this._getMemberDialogControl("MM_id_FileUploader");
            var sDocumentType = String(oMember.DocumentType || "").trim();

            // A file is considered present if it was just uploaded
            // (Document/File/DocumentName filled by onFacilityFileChange)
            // or if it is the document already stored on the member.
            var bHasFile = !!(
                oMember.File ||
                oMember.Document ||
                oMember.DocumentName ||
                this._selectedFile
            );

            // File Type selected but nothing uploaded -> block
            if (sDocumentType && !bHasFile) {
                // if (oFileUploader) {
                //     oFileUploader.setValueState("Error");
                //     oFileUploader.setValueStateText("Please upload a file for the selected document type");
                // }

                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("uploadFileSelected", [sDocumentType]));
                return false;
            }

            // File uploaded but no File Type selected -> block
            if (!sDocumentType && bHasFile) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("selectDocType"));
                return false;
            }

            if (oFileUploader) {
                oFileUploader.setValueState("None");
            }

            return true;
        },

        savepress: function () {
            var oMember = this.getView().getModel("Member").getData();

            if (!(utils._LCstrictValidationComboBox(this._getMemberDialogControl("idSelect"), "ID") &&
                utils._LCvalidateName(this._getMemberDialogControl("MM_id_MemberName"), "ID") &&
                utils._LCvalidateDate(this._getMemberDialogControl("MemberDOB"), "ID") &&
                utils._LCstrictValidationComboBox(this._getMemberDialogControl("MemberGenderCombo"), "ID") &&
                (oMember.Relation === "Self" || utils._LCstrictValidationComboBox(this._getMemberDialogControl("MemberRelationCombo"), "ID")) &&
                this._validateMemberContactFields() &&
                utils._LCstrictValidationComboBox(this._getMemberDialogControl("idDocumentType"), "ID"))) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("MB_fillMandatoryFields"));
                return;
            }

            if (!oMember.DocumentType) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("selectDocType"));
                return;
            }

            // File Type selected -> a file must actually be uploaded.
            // Applies to both CREATE and UPDATE.
            if (!this._validateMemberDocument(oMember)) {
                return;
            }

            if (this._mode === "CREATE" && !oMember.Document) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("Pleaseuploadadocument"));
                return;
            }

            // UserID is mandatory in the payload. In UPDATE mode the table
            // row may not carry it, so fall back to the logged-in profile.
            var sUserID = oMember.UserID ||
                (this._existingFileData && this._existingFileData.UserID) ||
                this._getLoggedInUserId() ||
                "";

            var sSTDCode = String(this._getMemberDialogControl("MemberSTDCode").getValue() || "").trim();
            var sMobileNo = String(this._getMemberDialogControl("MemberMobileNo").getValue() || "").replace(/\D/g, "");
            var sAddress = String(this._getMemberDialogControl("MemberAddress").getValue() || "").trim();

            return this._uploadDocument({
                MemberID: oMember.MemberID, UserID: sUserID, Salutation: oMember.Salutation,
                Name: oMember.Name, Relation: oMember.Relation, Gender: oMember.Gender,
                DateOfBirth: oMember.DateOfBirth ? oMember.DateOfBirth.split("/").reverse().join("-") : "",
                STDCode: sSTDCode, MobileNo: sMobileNo, Address: sAddress
            }, oMember);
        },

        _uploadDocument: async function (oMemberData, oDraft) {
            if (this._bSavingMember) return;
            this._bSavingMember = true;
            this.getBusyDialog();
            try {
                await this._saveMemberWithIdentityDocument(oMemberData, oDraft, this._mode === "CREATE", this._existingFileData?.DocumentType);

                if (this.UD_Dialog) {
                    this.UD_Dialog.close();
                }

                this._selectedFile = null;
                this._existingFileData = null;
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("docUploadSuccess"));
                await this._loadMembers(true);
            } catch (oError) {
                MessageToast.show(oError.message || oError.responseText || this.getView().getModel("i18n").getResourceBundle().getText("MB_errorUploadingDocum"));
            } finally {
                this._bSavingMember = false;
                this.closeBusyDialog();
            }
        },

        _generateMemberID: function () {
            var sUserID = this._getLoggedInUserId();
            var aMembers = this.getView().getModel("myBookings").getProperty("/Members") || [];
            var iMaxSuffix = 0;

            aMembers.forEach(function (oMember) {
                var sMemberID = String(oMember.MemberID || "");
                var aParts = sMemberID.split("_");
                var iSuffix = aParts.length === 2 && aParts[0] === sUserID ? parseInt(aParts[1], 10) : 0;

                if (!isNaN(iSuffix) && iSuffix > iMaxSuffix) {
                    iMaxSuffix = iSuffix;
                }
            });

            var sSuffix = iMaxSuffix + 1 < 10 ? "0" + (iMaxSuffix + 1) : String(iMaxSuffix + 1);
            return sUserID + "_" + sSuffix;
        },

        _previewDocument: async function (oDoc) {
            var sRawSource = String(oDoc.File || oDoc.Document || oDoc.Attachment || "").trim();
            var aDataUrlParts = /^data:([^;]+);base64,(.+)$/i.exec(sRawSource);
            var sRawBase64 = aDataUrlParts ? aDataUrlParts[2] : sRawSource;
            var sBase64 = this._normalizePreviewBase64(this._autoDecodePreviewBase64(sRawBase64));
            var sMimeType = String(oDoc.FileType || oDoc.MimeType || "").toLowerCase().trim();

            if (!sRawSource) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("Nodocumenttopreview"));
                return;
            }

            if (!sMimeType && aDataUrlParts) {
                sMimeType = aDataUrlParts[1];
            }

            sMimeType = this._normalizePreviewMimeType(sMimeType, sBase64);
            if (sMimeType === "application/octet-stream") {
                this._sPreviewBase64 = sBase64;
                this._sPreviewMimeType = sMimeType;
                this._sPreviewFileName = oDoc.FileName || oDoc.DocumentName || "Document Preview";
                this.onDownloadPreview();
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("unsupportedDocument"));
                return;
            }

            this._sPreviewBase64 = sBase64;
            this._sPreviewMimeType = sMimeType;
            this._sPreviewFileName = oDoc.FileName || oDoc.DocumentName || "Document Preview";

            if (this._oPreviewDialog) {
                this._oPreviewDialog.destroy();
                this._oPreviewDialog = null;
            }

            this._oPreviewDialog = await sap.ui.core.Fragment.load({
                id: this.getView().getId(),
                name: "sap.ui.com.project1.fragment.DocumentPreview",
                controller: this
            });
            this.getView().addDependent(this._oPreviewDialog);

            var oDialog = sap.ui.core.Fragment.byId(this.getView().getId(), "previewDialog");
            var oImage = sap.ui.core.Fragment.byId(this.getView().getId(), "previewImage");
            var oHtml = sap.ui.core.Fragment.byId(this.getView().getId(), "previewHtml");

            oDialog.setTitle(this._sPreviewFileName);
            oImage.setVisible(false);
            oImage.setSrc("");
            oHtml.setVisible(false);
            oHtml.setContent("");

            if (this._pdfBlobUrl) {
                URL.revokeObjectURL(this._pdfBlobUrl);
                this._pdfBlobUrl = null;
            }

            if (sMimeType.indexOf("image/") === 0) {
                var sImageSrc = "data:" + sMimeType + ";base64," + sBase64;
                var oNativeImg = new Image();

                oNativeImg.onload = function () {
                    var nViewportWidth = window.innerWidth * 0.8;
                    var nViewportHeight = window.innerHeight * 0.8;
                    var nImageRatio = oNativeImg.width / oNativeImg.height;
                    var nFinalWidth = nViewportWidth;
                    var nFinalHeight = nViewportWidth / nImageRatio;

                    if (nFinalHeight > nViewportHeight) {
                        nFinalHeight = nViewportHeight;
                        nFinalWidth = nViewportHeight * nImageRatio;
                    }

                    oDialog.setContentWidth(nFinalWidth + "px");
                    oDialog.setContentHeight(nFinalHeight + "px");
                    oImage.setSrc(sImageSrc);
                    oImage.setVisible(true);
                    oDialog.open();
                };

                oNativeImg.onerror = function () {
                    MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("previewimage"));
                }.bind(this);

                oNativeImg.src = sImageSrc;
                return;
            }

            if (sMimeType === "application/pdf") {
                var sByteChars;
                var aByteArrays = [];

                try {
                    sByteChars = atob(sBase64);
                } catch (oError) {
                    MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("pdfContentNot"));
                    return;
                }

                for (var iOffset = 0; iOffset < sByteChars.length; iOffset += 512) {
                    var sSlice = sByteChars.slice(iOffset, iOffset + 512);
                    var aByteNumbers = new Array(sSlice.length);
                    for (var i = 0; i < sSlice.length; i++) {
                        aByteNumbers[i] = sSlice.charCodeAt(i);
                    }
                    aByteArrays.push(new Uint8Array(aByteNumbers));
                }
                this._pdfBlobUrl = URL.createObjectURL(new Blob(aByteArrays, { type: "application/pdf" }));

                if (sap.ui.Device.system.phone) {
                    this.onDownloadPreview();
                    MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("fileDownloaded"));
                    return;
                }

                oHtml.setContent("<div style='width:100%;height:100%;overflow:hidden;display:flex;'><iframe src='" + this._pdfBlobUrl + "#toolbar=0&navpanes=0&scrollbar=0' style='border:none;width:100%;height:100%;display:block;overflow:hidden;' scrolling='auto' allowfullscreen></iframe></div>");
                oDialog.setContentWidth("85%");
                oDialog.setContentHeight("90%");
                oHtml.setVisible(true);
                oDialog.open();
                return;
            }

            this.onDownloadPreview();
        },

        _normalizePreviewBase64: function (sValue) {
            var sNormalized = String(sValue || "").replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/");
            var iRemainder = sNormalized.length % 4;

            if (iRemainder) {
                sNormalized += "=".repeat(4 - iRemainder);
            }

            return sNormalized;
        },

        _autoDecodePreviewBase64: function (sValue) {
            var sDecoded = String(sValue || "").replace(/\s/g, "");

            for (var i = 0; i < 5; i++) {
                try {
                    if (sDecoded.indexOf("iVB") === 0 || sDecoded.indexOf("/9j") === 0 || sDecoded.indexOf("JVBER") === 0 || sDecoded.indexOf("UklGR") === 0) {
                        return sDecoded;
                    }

                    sDecoded = atob(sDecoded);
                } catch (e) {
                    break;
                }
            }

            return sDecoded;
        },

        _normalizePreviewMimeType: function (sMimeType, sBase64) {
            var sType = String(sMimeType || "").toLowerCase().trim();

            if (sType === "pdf" || sType === ".pdf") {
                return "application/pdf";
            }
            if (sType === "jpg" || sType === "jpeg" || sType === ".jpg" || sType === ".jpeg") {
                return "image/jpeg";
            }
            if (sType === "png" || sType === ".png") {
                return "image/png";
            }
            if (sType === "webp" || sType === ".webp") {
                return "image/webp";
            }
            if (sType) {
                return sType;
            }
            if (sBase64.indexOf("iVB") === 0) {
                return "image/png";
            }
            if (sBase64.indexOf("/9j") === 0) {
                return "image/jpeg";
            }
            if (sBase64.indexOf("UklGR") === 0) {
                return "image/webp";
            }
            if (sBase64.indexOf("JVBER") === 0) {
                return "application/pdf";
            }

            return "application/octet-stream";
        },

        onDownloadPreview: function () {
            var sDownloadUrl;

            if (!this._sPreviewBase64) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("Nofileavailablefordownload"));
                return;
            }

            sDownloadUrl = this._sPreviewMimeType === "application/pdf" && this._pdfBlobUrl ?
                this._pdfBlobUrl :
                "data:" + (this._sPreviewMimeType || "application/octet-stream") + ";base64," + this._sPreviewBase64;

            var oLink = document.createElement("a");
            oLink.href = sDownloadUrl;
            oLink.download = this._sPreviewFileName || "Document";
            document.body.appendChild(oLink);
            oLink.click();
            document.body.removeChild(oLink);
        },

        onClosePreview: function () {
            if (this._pdfBlobUrl) {
                URL.revokeObjectURL(this._pdfBlobUrl);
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

        _prepareBranchComboData: function (aBookings) {
            var oBranchModel = this.getOwnerComponent().getModel("sBRModel");
            var aBranches = oBranchModel ? oBranchModel.getProperty("/") || [] : [];
            var aCodes = Array.from(new Set((aBookings || []).filter(function (oBooking) {
                return String(oBooking.Status || "").toLowerCase() === "assigned";
            }).map(function (oBooking) {
                return String(oBooking.BranchCode || "").trim();
            }).filter(Boolean)));

            return aCodes.map(function (sCode) {
                var oBranch = aBranches.find(function (oItem) {
                    return oItem.BranchID === sCode;
                });
                return {
                    BranchCode: sCode,
                    BranchName: oBranch && oBranch.Name || sCode
                };
            });
        },

        _prepareAssignedRoomData: function (aBookings) {
            var mRooms = {};

            return (aBookings || []).filter(function (oBooking) {
                return String(oBooking.Status || "").toLowerCase() === "assigned" && oBooking.BranchCode && oBooking.RoomNo;
            }).map(function (oBooking) {
                return {
                    BranchCode: String(oBooking.BranchCode).trim(),
                    RoomNo: String(oBooking.RoomNo).trim()
                };
            }).filter(function (oRoom) {
                var sKey = oRoom.BranchCode + "|" + oRoom.RoomNo;
                if (mRooms[sKey]) {
                    return false;
                }
                mRooms[sKey] = true;
                return true;
            });
        },

        _loadComplaints: async function (bSilent) {
            var oModel = this.getView().getModel("myBookings");
            var sUserID = this._getLoggedInUserId();

            if (!sUserID) {
                oModel.setProperty("/complain", []);
                oModel.setProperty("/complainCount", 0);
                if (!bSilent) {
                    MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("userDetailsNot"));
                }
                return;
            }

            if (!bSilent) {
                this.getBusyDialog();
            }
            try {
                var aRaw = await this._readComplaintsWithBookingStatus(sUserID);
                var oBranchModel = this.getOwnerComponent().getModel("sBRModel");
                var aBranches = oBranchModel ? oBranchModel.getProperty("/") || [] : [];
                var aComplaints = aRaw.map(function (oComplaint) {
                    var sBranchCode = oComplaint.BranchCode || "";
                    var oBranch = aBranches.find(function (oItem) {
                        return oItem.BranchID === sBranchCode;
                    });
                    return {
                        BookingID: oComplaint.BookingID || "",
                        BookingStatus: oComplaint.BookingStatus,
                        CustomerName: oComplaint.CustomerName || "",
                        ComplaintID: oComplaint.ComplaintID || oComplaint.ComplainID || oComplaint.ID || "",
                        ComplaintType: oComplaint.ComplaintType || "",
                        Description: oComplaint.Description || "",
                        ComplaintDescription: oComplaint.Description || "",
                        ComplaintRaisedDate: oComplaint.ComplaintRaisedDate || oComplaint.RaisedDate || "",
                        ComplaintStatus: oComplaint.Status || oComplaint.ComplaintStatus || "",
                        BranchCode: sBranchCode,
                        BranchName: oBranch && oBranch.Name || sBranchCode,
                        RoomNo: oComplaint.RoomNo || "",
                        FileName: oComplaint.FileName || "",
                        FileType: oComplaint.FileType || "",
                        File: oComplaint.File || "",
                        ExpectedResolvedDate: oComplaint.EstimatDate || oComplaint.ExpectedResolvedDate || "",
                        AssignedTo: oComplaint.AssignedBy || oComplaint.AssignedTo || ""
                    };
                });

                oModel.setProperty("/complain", aComplaints);
                oModel.setProperty("/complainCount", aComplaints.length);
            } catch (oError) {
                oModel.setProperty("/complain", []);
                oModel.setProperty("/complainCount", 0);
                if (!bSilent) {
                    MessageToast.show(oError.message || oError.responseText || this.getView().getModel("i18n").getResourceBundle().getText("unableLoadComplaints"));
                }
            } finally {
                if (!bSilent) {
                    this.closeBusyDialog();
                }
            }
        },

        _loadDamage: async function (bSilent) {
            var oModel = this.getView().getModel("myBookings");
            var sUserID = this._getLoggedInUserId();

            if (!sUserID) {
                oModel.setProperty("/damage", []);
                oModel.setProperty("/damageCount", 0);
                if (!bSilent) {
                    MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("userDetailsNot"));
                }
                return;
            }

            if (!bSilent) {
                this.getBusyDialog();
            }
            try {
                var oResponse = await this.ajaxReadWithJQuery("getHM_DamageBoth", { UserID: sUserID });
                var aHeaders = oResponse && oResponse.data && Array.isArray(oResponse.data.HM_Damage) ? oResponse.data.HM_Damage : [];
                var aItems = oResponse && oResponse.data && Array.isArray(oResponse.data.HM_DamageItem) ? oResponse.data.HM_DamageItem : [];
                var oBranchModel = this.getOwnerComponent().getModel("sBRModel");
                var aBranches = oBranchModel ? oBranchModel.getProperty("/") || [] : [];
                var mHeaders = new Map();
                var mItems = new Map();
                var aDamageRows = [];

                aHeaders.forEach(function (oHeader) {
                    var sDamageID = oHeader.DamageID || "";
                    var sBranchCode;
                    var oBranch;
                    if (!sDamageID) {
                        return;
                    }
                    sBranchCode = oHeader.BranchCode || "";
                    oBranch = aBranches.find(function (oItem) {
                        return oItem.BranchID === sBranchCode;
                    });
                    mHeaders.set(sDamageID, {
                        DamageID: sDamageID,
                        BookingID: oHeader.BookingID || "",
                        UserID: oHeader.UserID || "",
                        CustomerName: oHeader.CustomerName || "",
                        CustomerEmail: oHeader.CustomerEmail || "",
                        RoomNo: oHeader.RoomNo || "",
                        Currency: String(oHeader.Currency || "").trim(),
                        Status: oHeader.Status || "",
                        BedTypeName: oHeader.BedTypeName || "",
                        BranchCode: sBranchCode,
                        BranchName: oBranch && oBranch.Name || sBranchCode,
                        TotalCost: oHeader.TotalCost == null ? "" : oHeader.TotalCost,
                        ReturnDamageAmount: oHeader.ReturnDamageAmount == null ? "" : oHeader.ReturnDamageAmount,
                        ReturnDamageMode: oHeader.ReturnDamageMode == null ? "" : oHeader.ReturnDamageMode,
                        ReturnDamageTransactionID: oHeader.ReturnDamageTransactionID == null ? "" : oHeader.ReturnDamageTransactionID,
                        ReturnDamageDate: oHeader.ReturnDamageDate || null,
                        ReturningEmployeeName: oHeader.ReturningEmployeeName || "",
                        InvoiceDate: oHeader.InvoiceDate || null
                    });
                });

                aItems.forEach(function (oItem) {
                    var sDamageID = oItem.DamageID || "";
                    if (!sDamageID) {
                        return;
                    }
                    if (!mItems.has(sDamageID)) {
                        mItems.set(sDamageID, []);
                    }
                    mItems.get(sDamageID).push(oItem);
                });

                mHeaders.forEach(function (oHeader, sDamageID) {
                    var aDamageItems = mItems.get(sDamageID) || [];
                    if (!aDamageItems.length) {
                        aDamageRows.push(Object.assign({}, oHeader, {
                            ItemID: "",
                            ItemName: "",
                            Type: "",
                            Description: "",
                            Quantity: "",
                            Cost: "",
                            ItemCurrency: ""
                        }));
                        return;
                    }
                    aDamageItems.forEach(function (oItem) {
                        aDamageRows.push(Object.assign({}, oHeader, {
                            ItemID: oItem.ItemID || "",
                            ItemName: oItem.ItemName || "",
                            Type: oItem.Type || "",
                            Description: oItem.Description || "",
                            Quantity: oItem.Quantity == null ? "" : oItem.Quantity,
                            Cost: oItem.Cost == null ? "" : oItem.Cost,
                            ItemCurrency: String(oItem.Currency || "").trim()
                        }));
                    });
                });

                aItems.forEach(function (oItem) {
                    var sDamageID = oItem.DamageID || "";
                    if (sDamageID && !mHeaders.has(sDamageID)) {
                        aDamageRows.push({
                            DamageID: sDamageID,
                            BookingID: "",
                            CustomerName: "",
                            BranchCode: "",
                            BranchName: "",
                            RoomNo: "",
                            Status: "",
                            Currency: "",
                            TotalCost: "",
                            ItemID: oItem.ItemID || "",
                            ItemName: oItem.ItemName || "",
                            Type: oItem.Type || "",
                            Description: oItem.Description || "",
                            Quantity: oItem.Quantity == null ? "" : oItem.Quantity,
                            Cost: oItem.Cost == null ? "" : oItem.Cost,
                            ItemCurrency: String(oItem.Currency || "").trim()
                        });
                    }
                });

                oModel.setProperty("/damage", aDamageRows);
                oModel.setProperty("/damageCount", aDamageRows.length);
            } catch (oError) {
                oModel.setProperty("/damage", []);
                oModel.setProperty("/damageCount", 0);
                if (!bSilent) {
                    MessageToast.show(oError.message || oError.responseText || this.getView().getModel("i18n").getResourceBundle().getText("unableLoadDamage"));
                }
            } finally {
                if (!bSilent) {
                    this.closeBusyDialog();
                }
            }
        },

        _getComplaintControl: function (sId) {
            return Fragment.byId(this.createId("complaintDialog"), sId);
        },

        _setComplaintRoomComboData: function (sBranchCode, sSelectedRoomNo) {
            var oModel = this.getView().getModel("myBookings");
            var oTempModel = this.getView().getModel("complaintTemp");
            var sBranch = String(sBranchCode || "").trim();
            var sRoomNo = String(sSelectedRoomNo || "").trim();
            var aRooms = (oModel.getProperty("/AsgnRoomNo") || []).filter(function (oRoom) {
                return oRoom.BranchCode === sBranch;
            }).map(function (oRoom) {
                return { RoomNo: oRoom.RoomNo };
            });

            oTempModel.setProperty("/RoomCombo", aRooms);
            if (aRooms.length === 1) {
                sRoomNo = aRooms[0].RoomNo;
            } else if (!aRooms.some(function (oRoom) { return oRoom.RoomNo === sRoomNo; })) {
                sRoomNo = "";
            }
            oTempModel.setProperty("/RoomNo", sRoomNo);

            var oRoomCombo = this._getComplaintControl("idComplaintRoom");
            if (oRoomCombo) {
                oRoomCombo.setEditable(aRooms.length !== 1);
            }

            // Re-filter Customer Name / Booking ID for the resolved room
            this._applyComplaintCustomerFilter(sRoomNo);
        },

        // Full (branch level) customer + booking list returned by the last search
        _getComplaintCustomerData: function () {
            return Array.isArray(this._aComplaintCustomerData) ?
                this._aComplaintCustomerData : [];
        },

        // BookingIDs of the logged-in user's assigned bookings for one room
        _getBookingIDsForRoom: function (sRoomNo) {
            var oModel = this.getView().getModel("myBookings");
            var aBookings = oModel && oModel.getProperty("/bookings") || [];
            var sRoom = String(sRoomNo || "").trim();
            var sBranch = String(this.BranchCode || "").trim();

            return aBookings.filter(function (oBooking) {
                return String(oBooking.RoomNo || "").trim() === sRoom &&
                    (!sBranch || String(oBooking.BranchCode || "").trim() === sBranch) &&
                    String(oBooking.status || "").toLowerCase() === "assigned";
            }).map(function (oBooking) {
                return String(oBooking.BookingID || "").trim();
            }).filter(Boolean);
        },

        // Sets key + lock state of a complaint ComboBox
        _syncComplaintCombo: function (sId, sKey, bLock) {
            var oCombo = this._getComplaintControl(sId);
            if (!oCombo) {
                return;
            }

            oCombo.setSelectedKey(sKey);
            oCombo.setValue(sKey);
            oCombo.setEditable(!bLock);

            if (sKey) {
                oCombo.setValueState("None");
            }
        },

        // Clears Customer Name / Booking ID and unlocks both ComboBoxes
        _clearComplaintCustomerBooking: function () {
            var oTempModel = this.getView().getModel("complaintTemp");
            if (oTempModel) {
                oTempModel.setProperty("/CustomerName", "");
                oTempModel.setProperty("/BookingID", "");
            }

            ["MP_id_AddCustComboBox", "MP_id_AddBooking"].forEach(function (sId) {
                var oCombo = this._getComplaintControl(sId);
                if (oCombo) {
                    oCombo.setSelectedKey("");
                    oCombo.setValue("");
                    oCombo.setEditable(true);
                    oCombo.setValueState("None");
                }
            }.bind(this));
        },

        /**
         * Filters the Customer Name + Booking ID ComboBoxes by the selected room.
         * When the filtered data leaves a single option, the field is auto filled
         * and locked (non editable), same behaviour as Branch / Room No.
         */
        _applyComplaintCustomerFilter: function (sRoomNo) {
            var oView = this.getView();
            var oTempModel = oView.getModel("complaintTemp");
            var aAll = this._getComplaintCustomerData();

            // Customer data not loaded yet â†’ nothing to filter
            if (!oTempModel || !aAll.length) {
                return;
            }

            var sRoom = String(sRoomNo || "").trim();

            var bRoomInData = aAll.some(function (oItem) {
                return String(oItem.RoomNo || "").trim() !== "";
            });

            var aFiltered;
            var aRoomBookingIDs;

            if (!sRoom) {
                aFiltered = aAll.slice();
            } else if (bRoomInData) {
                // Service already returns the room of every booking
                aFiltered = aAll.filter(function (oItem) {
                    return String(oItem.RoomNo || "").trim() === sRoom;
                });
            } else {
                // Fallback: resolve the room via the user's own booking list
                aRoomBookingIDs = this._getBookingIDsForRoom(sRoom);
                aFiltered = aRoomBookingIDs.length ?
                    aAll.filter(function (oItem) {
                        return aRoomBookingIDs.indexOf(String(oItem.BookingID || "").trim()) > -1;
                    }) : aAll.slice();
            }

            // Never leave the user with an empty dropdown
            if (!aFiltered.length) {
                aFiltered = aAll.slice();
            }

            var oCustomerModel = oView.getModel("customerbookingdata");
            if (!oCustomerModel) {
                oCustomerModel = new JSONModel([]);
                oView.setModel(oCustomerModel, "customerbookingdata");
            }
            oCustomerModel.setData(aFiltered);

            var aCustomers = [];
            var aBookingIDs = [];

            aFiltered.forEach(function (oItem) {
                var sCustomerName = oItem.CustomerName;
                var sBooking = oItem.BookingID;

                if (sCustomerName && aCustomers.indexOf(sCustomerName) < 0) {
                    aCustomers.push(sCustomerName);
                }
                if (sBooking && aBookingIDs.indexOf(sBooking) < 0) {
                    aBookingIDs.push(sBooking);
                }
            });

            var sCustomer = String(oTempModel.getProperty("/CustomerName") || "").trim();
            var sBookingID = String(oTempModel.getProperty("/BookingID") || "").trim();

            if (aFiltered.length === 1) {
                sCustomer = aFiltered[0].CustomerName || "";
                sBookingID = aFiltered[0].BookingID || "";
            } else {
                if (aCustomers.indexOf(sCustomer) < 0) {
                    sCustomer = aCustomers.length === 1 ? aCustomers[0] : "";
                }
                if (aBookingIDs.indexOf(sBookingID) < 0) {
                    sBookingID = aBookingIDs.length === 1 ? aBookingIDs[0] : "";
                }
            }

            oTempModel.setProperty("/CustomerName", sCustomer);
            oTempModel.setProperty("/BookingID", sBookingID);

            // Lock when only one value is possible for the picked room
            this._syncComplaintCombo("MP_id_AddCustComboBox", sCustomer, aCustomers.length === 1);
            this._syncComplaintCombo("MP_id_AddBooking", sBookingID, aBookingIDs.length === 1);
        },

        onPressRaiseComplaint: function () {
            this._openComplaintDialog();
        },

        _openComplaintDialog: async function (oComplaint) {
            if (this._bOpeningComplaintDialog) {
                return;
            }

            var oView = this.getView();
            var oModel = oView.getModel("myBookings");
            var oTempModel = oView.getModel("complaintTemp");
            var aBranches = oModel.getProperty("/BranchCombo") || [];
            var sBranchCode = oComplaint ? String(oComplaint.BranchCode || "").trim() : (aBranches.length === 1 ? aBranches[0].BranchCode : "");
            var sFile = oComplaint ? this._extractComplaintBase64(oComplaint.File) : "";
            var sFileName = oComplaint && oComplaint.FileName || "";
            var sFileType = oComplaint && oComplaint.FileType || "";
            var sSavedCustomer = oComplaint && String(oComplaint.CustomerName || "").trim() || "";
            var sSavedBookingID = oComplaint && String(oComplaint.BookingID || "").trim() || "";

            // Never reuse the previous dialog's customer/booking data
            this._aComplaintCustomerData = [];
            oView.setModel(new JSONModel([]), "customerbookingdata");

            oTempModel.setData(Object.assign(this._getInitialComplaintData(), {
                ComplaintID: oComplaint && oComplaint.ComplaintID || "",
                ComplaintType: oComplaint && oComplaint.ComplaintType || "",
                RoomNo: oComplaint && oComplaint.RoomNo || "",
                Description: oComplaint && (oComplaint.Description || oComplaint.ComplaintDescription) || "",
                BranchCode: sBranchCode,
                CustomerName: sSavedCustomer,
                BookingID: sSavedBookingID,
                FileName: sFileName,
                FileType: sFileType,
                FileContent: sFile,
                Documents: sFileName ? [{ FileName: sFileName, DocumentType: sFileType, FileType: sFileType, File: sFile, Base64: sFile, size: Math.ceil(sFile.length * 0.75) }] : [],
                isEditMode: !!oComplaint
            }));
            this.BranchCode = sBranchCode;
            this._setComplaintRoomComboData(sBranchCode, oComplaint && oComplaint.RoomNo || "");

            this._bOpeningComplaintDialog = true;
            try {
                if (sBranchCode) {
                    var aCustomers = await this.onSearch(!oComplaint);
                    if (!oComplaint && !aCustomers) return;
                }
                if (oView.bIsDestroyed) {
                    return;
                }

                var oDialog = this._oComplaintDialog || await this.loadFragment({
                    id: "complaintDialog",
                    name: "sap.ui.com.project1.fragment.Complaint"
                });
                if (oView.bIsDestroyed) {
                    return;
                }

                this._oComplaintDialog = oDialog;
                oDialog.setTitle(this.getI18nText(oComplaint ? "editComplaint" : "raiseNewComplaint"));
                oDialog.open();
                this._resetComplaintValidationStates();

                var oBranchCombo = this._getComplaintControl("idBranchCombo");
                if (oBranchCombo) {
                    oBranchCombo.setEditable(aBranches.length !== 1);
                }

                // Controls only exist once the fragment is loaded, so apply the
                // room lock + customer/booking filter here as well
                var aRooms = oTempModel.getProperty("/RoomCombo") || [];
                var oRoomCombo = this._getComplaintControl("idComplaintRoom");
                if (oRoomCombo) {
                    oRoomCombo.setEditable(aRooms.length !== 1);
                }

                this._applyComplaintCustomerFilter(oTempModel.getProperty("/RoomNo"));

                // Keep whatever was saved on the complaint being edited
                // (lock state stays as decided by the filter)
                this._forceComplaintSelection("MP_id_AddCustComboBox", "/CustomerName", sSavedCustomer);
                this._forceComplaintSelection("MP_id_AddBooking", "/BookingID", sSavedBookingID);
            } catch (oError) {
                if (!oView.bIsDestroyed) {
                    console.error("Failed to open complaint dialog:", oError);
                    MessageToast.show(this.getI18nText("unableLoadComplaints"));
                }
            } finally {
                this._bOpeningComplaintDialog = false;
            }
        },

        // Restores a saved value on a complaint ComboBox without touching its lock state
        _forceComplaintSelection: function (sId, sModelPath, sValue) {
            if (!sValue) {
                return;
            }

            var oTempModel = this.getView().getModel("complaintTemp");
            var oCombo = this._getComplaintControl(sId);

            if (oTempModel) {
                oTempModel.setProperty(sModelPath, sValue);
            }

            if (oCombo) {
                oCombo.setSelectedKey(sValue);
                oCombo.setValue(sValue);
                oCombo.setValueState("None");
            }
        },

        _extractComplaintBase64: function (vFile) {
            var aBytes = vFile && vFile.data && Array.isArray(vFile.data) ? vFile.data : vFile;
            if (!Array.isArray(aBytes)) {
                return typeof aBytes === "string" ? aBytes : "";
            }
            return this._bufferToBase64(aBytes);
        },

        onCloseComplaintDialog: function () {
            if (this._oComplaintDialog) {
                this._oComplaintDialog.close();
            }
            this.getView().getModel("complaintTemp").setData(this._getInitialComplaintData());

            // Drop cached customer data and unlock the dependent fields
            this._aComplaintCustomerData = [];
            this._clearComplaintCustomerBooking();

            var oRoomCombo = this._getComplaintControl("idComplaintRoom");
            if (oRoomCombo) {
                oRoomCombo.setEditable(true);
            }

            this._resetComplaintValidationStates();
        },

        _resetComplaintValidationStates: function () {
            ["idBranchCombo", "idComplaintType", "idComplaintRoom", "idComplaintDesc", "MP_id_AddCustComboBox", "MP_id_AddBooking"].forEach(function (sId) {
                var oControl = this._getComplaintControl(sId);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                }
            }.bind(this));
        },

        onComplaintTypeChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        onComplaintRoomChange: function (oEvent) {
            var bValid = utils._LCstrictValidationComboBox(oEvent);
            var oCombo = oEvent.getSource ? oEvent.getSource() : oEvent;
            var sRoomNo = bValid ? String(oCombo.getSelectedKey() || "").trim() : "";
            var oTempModel = this.getView().getModel("complaintTemp");

            if (oTempModel) {
                oTempModel.setProperty("/RoomNo", sRoomNo);
            }

            // Room cleared or invalid â†’ release the dependent fields
            if (!sRoomNo) {
                this._clearComplaintCustomerBooking();
                return;
            }

            // Narrow Customer Name + Booking ID to the picked room and lock
            // them when only one value remains
            this._applyComplaintCustomerFilter(sRoomNo);
        },

        onComplaintDescLiveChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        onComBranch: async function (oEvent) {
            const oCombo = oEvent.getSource();
            const sBranchCode = utils._LCstrictValidationComboBox(oCombo, "ID") ? oCombo.getSelectedKey() : "";
            const oView = this.getView();
            const oTemp = oView.getModel("complaintTemp");
            const oDraft = oTemp.getData();
            const bCheck = !!sBranchCode && !oDraft.isEditMode && oView.getModel("myBookings").getProperty("/BranchCombo")?.length > 1;
            // Ignore responses for a previous selection or a closed dialog.
            const oRequest = {};
            this._oComplaintBranchRequest = oRequest;
            const isCurrent = () => !oView.bIsDestroyed && oTemp.getData() === oDraft && this._oComplaintBranchRequest === oRequest;
            this.BranchCode = sBranchCode;
            this._aComplaintCustomerData = [];
            this._clearComplaintCustomerBooking();
            oView.setModel(new JSONModel([]), "customerbookingdata");
            this._setComplaintRoomComboData(bCheck ? "" : sBranchCode, "");
            oTemp.setProperty("/checkingBranch", bCheck);
            if (!sBranchCode) return;

            try {
                const aCustomers = await this.onSearch(bCheck);
                if (!bCheck || !isCurrent()) return;
                if (aCustomers === null) {
                    this.BranchCode = "";
                    oTemp.setProperty("/BranchCode", "");
                    oCombo.setSelectedKey("");
                    oCombo.setValue("");
                    return;
                }
                this._setComplaintRoomComboData(sBranchCode, "");
            } finally {
                if (bCheck && isCurrent()) oTemp.setProperty("/checkingBranch", false);
            }
        },

        onSearch: async function (bCheckRaiseComplaint) {
            const oView = this.getView();
            const sBranchCode = this.BranchCode;
            const sUserID = this._getLoggedInUserId();
            const oTemp = oView.getModel("complaintTemp");
            const oDraft = oTemp.getData();
            const oSelection = this._oComplaintBranchRequest;
            const isCurrent = () => !oView.bIsDestroyed && oTemp.getData() === oDraft && this._oComplaintBranchRequest === oSelection;
            this.getBusyDialog();
            try {
                const oResponse = await this.ajaxReadWithJQuery("HM_CustomerReadCall", {
                    BranchCode: sBranchCode, UserID: sUserID, Status: "Assigned"
                }, false);
                if (!isCurrent()) return null;
                if (oResponse?.success === false) {
                    throw new Error(this.getI18nText("MB_failedLoadCustomer"));
                }
                const vRows = oResponse?.commentData;
                const aRows = Array.isArray(vRows) ? vRows : (vRows ? [vRows] : []);
                if (bCheckRaiseComplaint && (oResponse === false || aRows[0]?.RaiseComplaint === false)) {
                    const oModel = oView.getModel("myBookings");
                    const sBranchName = oModel.getProperty("/BranchCombo")?.find(oBranch =>
                        oBranch.BranchCode === sBranchCode && oBranch.BranchName !== sBranchCode)?.BranchName
                        || oModel.getProperty("/bookings")?.find(oBooking => oBooking.BranchCode === sBranchCode)?.BranchName
                        || sBranchCode;
                    MessageBox.error(this.getI18nText("onlineComplaintsNotAccepted", [sBranchName]), {
                        styleClass: "myUnifiedBtn"
                    });
                    return null;
                }
                const aCustomers = aRows.filter(Boolean).map(oRow => ({
                    ...oRow,
                    CustomerName: String(oRow.CustomerName || "").trim(),
                    BookingID: String(oRow.BookingID || "").trim(),
                    RoomNo: String(oRow.RoomNo || "").trim()
                }));
                this._aComplaintCustomerData = aCustomers;
                oView.setModel(new JSONModel(aCustomers), "customerbookingdata");
                this._applyComplaintCustomerFilter(oTemp.getProperty("/RoomNo"));
                return aCustomers;
            } catch (oError) {
                if (isCurrent()) {
                    if (bCheckRaiseComplaint) {
                        MessageBox.error(this.getI18nText("complaintEligibilityFailed"), {
                            styleClass: "myUnifiedBtn"
                        });
                    } else {
                        MessageToast.show(oError?.responseText || this.getI18nText("MB_failedLoadCustomer"));
                    }
                }
                return null;
            } finally {
                this.closeBusyDialog();
            }
        },

        onChangeAddCustomer: function (oEvent) {
            utils._LCstrictValidationComboBox(oEvent);
            var sCustomer = oEvent.getSource().getSelectedKey();
            var aData = this.getView().getModel("customerbookingdata").getData() || [];
            var oSelected = aData.find(function (oItem) { return oItem.CustomerName === sCustomer; });
            if (oSelected) {
                this.getView().getModel("complaintTemp").setProperty("/CustomerName", oSelected.CustomerName);
                this.getView().getModel("complaintTemp").setProperty("/BookingID", oSelected.BookingID);
            }
        },

        onChangeBookingID: function (oEvent) {
            utils._LCstrictValidationComboBox(oEvent);
            var sBookingID = oEvent.getSource().getSelectedKey();
            var aData = this.getView().getModel("customerbookingdata").getData() || [];
            var oSelected = aData.find(function (oItem) { return oItem.BookingID === sBookingID; });
            if (oSelected) {
                this.getView().getModel("complaintTemp").setProperty("/BookingID", oSelected.BookingID);
                this.getView().getModel("complaintTemp").setProperty("/CustomerName", oSelected.CustomerName);
            }
        },

        onComplaintFileChange: async function (oEvent) {
            var oUploader = oEvent.getSource();
            var oFile = oEvent.getParameter("files") && oEvent.getParameter("files")[0];
            var aAllowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
            var nMaxSizeKB = 400;
            var nMaxSizeBytes = nMaxSizeKB * 1024;
            if (!oFile) {
                return;
            }
            if (oFile.type && aAllowedTypes.indexOf(oFile.type) < 0) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("onlyJpgPng"));
                oUploader.clear();
                return;
            }

            var oProcessedFile = oFile;
            try {
                if (oFile.size > nMaxSizeBytes) {
                    if (typeof imageCompression === "undefined") {
                        throw new Error("Compression library missing");
                    }
                    oProcessedFile = await imageCompression(oFile, {
                        maxSizeMB: (nMaxSizeKB - 10) / 1024,
                        maxWidthOrHeight: 1920,
                        useWebWorker: true,
                        initialQuality: 0.95
                    });

                    if (oProcessedFile.size > nMaxSizeBytes) {
                        MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("fileCompressionFailed", [oFile.name]));
                        return;
                    }
                }
                var sBase64 = await new Promise(function (resolve, reject) {
                    var oReader = new FileReader();
                    oReader.onload = function () { resolve(String(oReader.result || "").split(",")[1] || ""); };
                    oReader.onerror = reject;
                    oReader.readAsDataURL(oProcessedFile);
                });
                var oType = this._getComplaintControl("idComplaintType");
                var sType = oType && oType.getValue() || "Complaint";
                var sExtension = oFile.name.indexOf(".") > -1 ? oFile.name.split(".").pop().toLowerCase() : "jpg";
                var sFileName = sType + "." + sExtension;
                var oTempModel = this.getView().getModel("complaintTemp");
                oTempModel.setProperty("/Documents", [{ FileName: sFileName, DocumentType: oProcessedFile.type, FileType: oProcessedFile.type, File: sBase64, Base64: sBase64, size: oProcessedFile.size }]);
                oTempModel.setProperty("/FileName", sFileName);
                oTempModel.setProperty("/FileType", oProcessedFile.type);
                oTempModel.setProperty("/FileContent", sBase64);
            } catch (oError) {
                MessageBox.error(oError.message || this.getView().getModel("i18n").getResourceBundle().getText("compressionFailedTry"), {
                    styleClass: "myUnifiedBtn"
                });
            } finally {
                oUploader.clear();
            }
        },

        onComplaintDeleteDoc: function () {
            var oTempModel = this.getView().getModel("complaintTemp");
            oTempModel.setProperty("/Documents", []);
            oTempModel.setProperty("/FileName", "");
            oTempModel.setProperty("/FileType", "");
            oTempModel.setProperty("/FileContent", "");
        },

        onComplaintPreviewDoc: function (oEvent) {
            var oDocument = oEvent.getSource().getBindingContext("complaintTemp").getObject();
            this._previewDocument({
                File: oDocument.File || oDocument.Base64,
                FileName: oDocument.FileName,
                FileType: oDocument.FileType || oDocument.DocumentType
            });
        },

        onSaveComplaint: async function () {
            var oTempModel = this.getView().getModel("complaintTemp");
            var oData = oTempModel.getData();
            var oBranch = this._getComplaintControl("idBranchCombo");
            var oRoom = this._getComplaintControl("idComplaintRoom");
            var oCustomer = this._getComplaintControl("MP_id_AddCustComboBox");
            var oBooking = this._getComplaintControl("MP_id_AddBooking");
            var oType = this._getComplaintControl("idComplaintType");
            var oDescription = this._getComplaintControl("idComplaintDesc");

            if (!utils._LCstrictValidationComboBox(oBranch, "ID") ||
                !utils._LCstrictValidationComboBox(oRoom, "ID") ||
                !utils._LCstrictValidationComboBox(oCustomer, "ID") ||
                !utils._LCstrictValidationComboBox(oBooking, "ID") ||
                !utils._LCvalidateMandatoryField(oType, "ID") ||
                !utils._LCvalidateMandatoryField(oDescription, "ID")) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("fillAllRequired"));
                return;
            }

            var oUser = this._getLoggedInUser();
            var sLoggedInEmail = String(oUser.EmailID || "").trim();
            var oSelectedBranch = oBranch.getSelectedItem();
            var sBranchName = oSelectedBranch ? String(oSelectedBranch.getText() || "").trim() : "";
            var oComplaintData = {
                UserID: this._getLoggedInUserId(),
                RaisedBy: oUser.UserName || oUser.EmployeeName || "",
                ComplaintType: oType.getValue(),
                Description: oData.Description,
                Status: "Pending",
                ComplaintRaisedDate: new Date().toISOString().split("T")[0],
                RoomNo: oData.RoomNo,
                BranchCode: oBranch.getSelectedKey(),
                FileName: oData.FileName || "",
                FileType: oData.FileType || "",
                File: oData.FileContent || "",
                BookingID: oData.BookingID,
                CustomerName: oData.CustomerName,
                CustomerEmail: sLoggedInEmail,
                BranchName: sBranchName,
                emailIds: sLoggedInEmail
            };

            this.getBusyDialog();
            try {
                if (oData.ComplaintID) {
                    if (!await this._validateComplaintBookingForUpdate(this.getView().getModel("myBookings"), oData.ComplaintID)) {
                        return;
                    }
                    await this.ajaxUpdateWithJQuery("HM_Complaint", {
                        data: {
                            ComplaintType: oComplaintData.ComplaintType,
                            Description: oComplaintData.Description,
                            BookingID: oComplaintData.BookingID,
                            CustomerName: oComplaintData.CustomerName,
                            CustomerEmail: oComplaintData.CustomerEmail,
                            BranchName: oComplaintData.BranchName,
                            RoomNo: oComplaintData.RoomNo,
                            BranchCode: oComplaintData.BranchCode,
                            FileName: oComplaintData.FileName,
                            FileType: oComplaintData.FileType,
                            File: oComplaintData.File,
                            emailIds: oComplaintData.emailIds,
                            Updated:true,
                            Status: "Pending",
                        },
                        filters: { ComplaintID: oData.ComplaintID }
                    });
                } else {
                    await this.ajaxCreateWithJQuery("HM_Complaint", { data: oComplaintData });
                }
                this._oComplaintDialog.close();
                MessageToast.show(oData.ComplaintID
                    ? this.getView().getModel("i18n").getResourceBundle().getText("complaintUpdatedSuccessfully")
                    : this.getView().getModel("i18n").getResourceBundle().getText("complaintSavedSuccessfully"));
                this.getView().getModel("myBookings").setProperty("/selectedTab", "Complaints");
                this.byId("idMyBookingsTabHeader").setSelectedKey("Complaints");
                await this._loadComplaints(true);
            } catch (oError) {
                MessageToast.show(oError.message || oError.responseText || this.getView().getModel("i18n").getResourceBundle().getText("MB_errorSavingComplain"));
            } finally {
                this.closeBusyDialog();
            }
        },

        onPressComplaintRow: function (oEvent) {
            var oComplaint = oEvent.getSource().getBindingContext("myBookings").getObject();
            var sStatus = String(oComplaint.ComplaintStatus || "").trim().toLowerCase();
            if (["in progress", "resolved"].indexOf(sStatus) > -1) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("complaintsStatusProgress"));
                return;
            }
            if (!Formatter.canEditComplaintForBooking(oComplaint.BookingStatus)) {
                return;
            }
            this._openComplaintDialog(oComplaint);
        },

        /* ==================== REQUEST SUPPORT ==================== */

        _getSupportUserContext: async function () {
            if (this._oSupportUserContext) {
                return this._oSupportUserContext;
            }

            var oProfileModel = this.getView().getModel("profileData");
            var oLoggedInUser = this._getLoggedInUser();
            var sUserID = (oProfileModel && oProfileModel.getProperty("/UserID")) || oLoggedInUser.UserID || oLoggedInUser.EmployeeID || "";

            var oContext = {
                UserID: sUserID,
                UserName: oLoggedInUser.UserName || oLoggedInUser.EmployeeName || "",
                Email: oLoggedInUser.EmailID || ""
            };

            if (sUserID) {
                try {
                    var oResp = await this.ajaxReadWithJQuery("HM_Login", {
                        UserID: sUserID
                    });
                    var oRow = Array.isArray(oResp && oResp.data) ? oResp.data[0] : (oResp && oResp.data);
                    if (oRow) {
                        oContext = {
                            UserID: oRow.UserID || sUserID,
                            UserName: oRow.UserName || oContext.UserName,
                            Email: oRow.EmailID || oContext.Email
                        };
                    }
                } catch (err) {
                    console.error("Error reading HM_Login for support request", err);
                }
            }

            this._oSupportUserContext = oContext;
            return oContext;
        },

        onSupportRequest: async function () {
            var oView = this.getView();
            var oContext;

            this.getBusyDialog();
            try {
                oContext = await this._getSupportUserContext();
            } finally {
                this.closeBusyDialog();
            }

            oView.getModel("MP_SupportModel").setData({
                TicketID: "",
                dialogTitle: "Support Request",
                IssueName: "",
                IssueType: "",
                IssueDescription: "",
                RaisedBy: oContext.UserName || "",
                Email: oContext.Email || "",
                UserID: oContext.UserID || ""
            });
            this._resetSupportDialogState();
            oView.getModel("MP_SupportImages").setData([]);
            this._iExistingSupportImageCount = 0;
            this._bSupportImagesLoaded = false;

            await this._openSupportDialog();
        },

        onPressSupportRow: async function (oEvent) {
            // The Raised Support table is bound to "myBookings>", so the row
            // context must be resolved with that model name.
            var oContext = oEvent.getSource().getBindingContext("myBookings") ||
                oEvent.getSource().getBindingContext("profileData");
            var oTicket = oContext && oContext.getObject();

            if (!oTicket || !oTicket.TicketID) {
                MessageToast.show(this.i18nModel.getText("TicketIDnotfound"));
                return;
            }

            var sStatus = (oTicket.Status || "").trim().toLowerCase();
            if (sStatus !== "open") {
                MessageToast.show(this.i18nModel.getText("Onlyopensupportrequestscanbeedited"));
                return;
            }

            var oView = this.getView();
            var oUserContext = await this._getSupportUserContext();

            oView.getModel("MP_SupportModel").setData({
                TicketID: oTicket.TicketID,
                dialogTitle: "Edit Support Request",
                IssueName: oTicket.IssueName || "",
                IssueType: oTicket.IssueType || "",
                IssueDescription: oTicket.IssueDescription || "",
                RaisedBy: oTicket.RaisedBy || oUserContext.UserName || "",
                Email: oTicket.Email || oUserContext.Email || "",
                UserID: oUserContext.UserID || ""
            });

            this._resetSupportDialogState();
            await this._loadSupportTicketImages(oTicket.TicketID);
            await this._openSupportDialog();
        },

        _loadSupportTicketImages: async function (sTicketID) {
            var oImagesModel = this.getView().getModel("MP_SupportImages");
            if (oImagesModel) {
                oImagesModel.setData([]);
            }
            this._iExistingSupportImageCount = 0;
            this._bSupportImagesLoaded = false;

            if (!sTicketID) {
                return;
            }

            this.getBusyDialog();
            try {
                var aImages = await this._fetchSupportTicketImages(sTicketID);
                this._bSupportImagesLoaded = true;
                if (oImagesModel) {
                    oImagesModel.setData(aImages);
                }
                this._iExistingSupportImageCount = aImages.length;
            } catch (err) {
                console.error("Error loading support ticket images", err);
            } finally {
                this.closeBusyDialog();
            }
        },

        _fetchSupportTicketImages: async function (sTicketID) {
            var oResp = await this.ajaxReadWithJQuery("HM_Supportdata", {
                TicketID: sTicketID
            });

            var oRecord = Array.isArray(oResp && oResp.data) ? oResp.data[0] : (oResp && oResp.data);
            if (!oRecord) {
                return [];
            }

            var aImages = [];
            [1, 2, 3].forEach(function (i) {
                var sContent = oRecord["Photo" + i];
                if (!sContent) {
                    return;
                }
                aImages.push({
                    key: "Photo" + i,
                    name: oRecord["Photo" + i + "Name"] || "Image " + i,
                    type: oRecord["Photo" + i + "Type"] || "",
                    content: sContent,
                    source: "existing"
                });
            });

            return aImages;
        },

        onPressSupportImageView: async function (oEvent) {
            // The Raised Support table is bound to "myBookings>", so the row
            // context must be resolved with that model name.
            var oContext = oEvent.getSource().getBindingContext("myBookings") ||
                oEvent.getSource().getBindingContext("profileData");
            var oTicket = oContext && oContext.getObject();

            if (!oTicket || !oTicket.TicketID) {
                MessageToast.show(this.i18nModel.getText("TicketIDnotfound"));
                return;
            }

            this.getBusyDialog();
            var aImages = [];
            try {
                aImages = await this._fetchSupportTicketImages(oTicket.TicketID);
            } catch (err) {
                console.error("Error loading support images", err);
                MessageToast.show(err?.message || err?.responseText || this.getView().getModel("i18n").getResourceBundle().getText("failedLoadImages"));
                return;
            } finally {
                this.closeBusyDialog();
            }

            if (!aImages.length) {
                MessageBox.information(this.getView().getModel("i18n").getResourceBundle().getText("noImagesUploaded"), {
                    styleClass: "myUnifiedBtn"
                });
                return;
            }

            this._openSupportImageCarousel(aImages);
        },

        _openSupportImageCarousel: function (aImages) {
            var aCarouselPages = aImages.map(function (oImage) {
                var sBase64 = this._fileToBase64(oImage.content).replace(/\s/g, "");
                if (sBase64.indexOf("data:image") !== 0) {
                    var sType = oImage.type || "";
                    if (sType.indexOf("image/") !== 0) {
                        sType = sBase64.indexOf("/9j") === 0 ? "image/jpeg" :
                            (sBase64.indexOf("UklGR") === 0 ? "image/webp" : "image/png");
                    }
                    sBase64 = "data:" + sType + ";base64," + sBase64;
                }

                return new sap.m.FlexBox({
                    width: "100%",
                    height: "100%",
                    alignItems: "Center",
                    justifyContent: "Center",
                    renderType: "Bare",
                    items: [
                        new sap.m.Image({
                            src: sBase64,
                            densityAware: false,
                            decorative: false
                        }).addStyleClass("supportCarouselImage")
                    ]
                }).addStyleClass("supportCarouselImagePage");
            }.bind(this));

            var oCarousel = new sap.m.Carousel({
                pages: aCarouselPages,
                width: "100%",
                height: "100%",
                showPageIndicator: false
            }).addStyleClass("supportImageCarousel");

            if (this._oSupportImageDialog) {
                this._oSupportImageDialog.destroy();
            }

            this._oSupportImageDialog = new sap.m.Dialog({
                title: "Support Images",
                contentWidth: "80vw",
                contentHeight: "80vh",
                resizable: true,
                draggable: true,
                verticalScrolling: false,
                content: [oCarousel],
                endButton: new sap.m.Button({
                    text: "Close",
                    press: function () {
                        this._oSupportImageDialog.close();
                    }.bind(this)
                }).addStyleClass("myUnifiedBtn"),
                afterClose: function () {
                    this._oSupportImageDialog.destroy();
                    this._oSupportImageDialog = null;
                }.bind(this)
            }).addStyleClass("supportImageDialog");

            this._oSupportImageDialog.open();
        },

        _openSupportDialog: async function () {
            var oView = this.getView();

            if (!this._oSupportRequestDialog) {
                this._oSupportRequestDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "sap.ui.com.project1.fragment.ManageProfileSupportRequest",
                    controller: this
                });

                oView.addDependent(this._oSupportRequestDialog);
                this._oSupportRequestDialog.setModel(oView.getModel("MP_SupportModel"), "MP_SupportModel");
                this._oSupportRequestDialog.setModel(oView.getModel("MP_SupportImages"), "MP_SupportImages");
            }

            this._oSupportRequestDialog.open();
        },

        _resetSupportDialogState: function () {
            var oImagesModel = this.getView().getModel("MP_SupportImages");
            if (oImagesModel) {
                oImagesModel.setData([]);
            }
            this._bSupportImageProcessing = false;

            ["MPSR_id_IssueName", "MPSR_id_IssueType", "MPSR_id_IssueDescription"].forEach(function (sId) {
                var oControl = this.byId(sId);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                }
            }.bind(this));

            var oUploader = this.byId("MPSR_id_FileUploader");
            if (oUploader) {
                oUploader.clear();
            }
        },

        onMPSupportDialogCancel: function () {
            this._resetSupportDialogState();

            var oSupportModel = this.getView().getModel("MP_SupportModel");
            if (oSupportModel) {
                oSupportModel.setData({
                    TicketID: "",
                    dialogTitle: "Support Request",
                    IssueName: "",
                    IssueType: "",
                    IssueDescription: "",
                    RaisedBy: "",
                    Email: "",
                    UserID: ""
                });
            }

            var oImagesModel = this.getView().getModel("MP_SupportImages");
            if (oImagesModel) {
                oImagesModel.setData([]);
            }

            if (this._oSupportRequestDialog) {
                this._oSupportRequestDialog.close();
            }
        },

        onMPSupportIssueNameChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        onMPSupportIssueTypeChange: function (oEvent) {
            utils._LCstrictValidationComboBox(oEvent);
        },

        onMPSupportDescriptionChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        onMPSupportFileChange: async function (oEvent) {
            var oFiles = oEvent.getParameter("files");
            if (!oFiles || oFiles.length === 0) {
                return;
            }

            if (this._bSupportImageProcessing) {
                MessageToast.show(this.i18nModel.getText("Pleasewaitimagesarestillbeingprocessed"));
                oEvent.getSource().clear();
                return;
            }

            var oView = this.getView();
            var oImagesModel = oView.getModel("MP_SupportImages");
            var aImages = oImagesModel.getData() || [];
            var aExisting = aImages.filter(function (image) {
                return image.source === "existing";
            });
            var aNew = aImages.filter(function (image) {
                return image.source === "new";
            });

            var sTicketID = oView.getModel("MP_SupportModel").getProperty("/TicketID") || "";
            var bIsEdit = !!sTicketID;

            if (bIsEdit) {
                var iRemaining = 3 - aExisting.length;
                if (aNew.length + oFiles.length > iRemaining) {
                    MessageToast.show(this.i18nModel.getText("Maximumimagesallowed"));
                    oEvent.getSource().clear();
                    return;
                }
            } else if (aNew.length + oFiles.length > 3) {
                MessageToast.show(this.i18nModel.getText("canUploadthree"));
                oEvent.getSource().clear();
                return;
            }

            for (var i = 0; i < oFiles.length; i++) {
                var oFile = oFiles[i];
                var bDuplicate = aNew.some(function (image) {
                    return image.originalFilename === oFile.name;
                });
                if (bDuplicate) {
                    MessageToast.show(this.i18nModel.getText("Thisfileisalreadyuploadedandcannotbeuploadedagain"));
                    oEvent.getSource().clear();
                    return;
                }
                if (!oFile.type.match(/^image\/(jpeg|jpg|png)$/)) {
                    MessageToast.show(this.i18nModel.getText("invalidImageFile", [oFile.name]));
                    oEvent.getSource().clear();
                    return;
                }
            }

            var sIssueType = oView.getModel("MP_SupportModel").getProperty("/IssueType") || "";
            var sBaseName = sIssueType || "support";

            var iMaxNamedSuffix = aImages.reduce(function (iMax, image) {
                var oMatch = new RegExp("^" + sBaseName + " (\\d+)$").exec(image.name || "");
                return oMatch ? Math.max(iMax, parseInt(oMatch[1], 10)) : iMax;
            }, 0);

            this._bSupportImageProcessing = true;
            oImagesModel.setData(aImages.concat([{
                key: "processing",
                name: "Compressing...",
                source: "processing"
            }]));

            await this._yieldForRender();

            try {
                var aAdded = [];
                for (var j = 0; j < oFiles.length; j++) {
                    var oCurrentFile = oFiles[j];
                    var oProcessedFile = oCurrentFile;
                    var MAX_SIZE_KB = 400;
                    var iMaxSizeBytes = MAX_SIZE_KB * 1024;
                    var bIsImage = oCurrentFile.type === "image/jpeg" || oCurrentFile.type === "image/jpg" || oCurrentFile.type === "image/png";

                    if (oCurrentFile.size > iMaxSizeBytes && bIsImage) {
                        if (typeof imageCompression === "undefined") {
                            throw new Error("Compression library missing");
                        }
                        oProcessedFile = await imageCompression(oCurrentFile, {
                            maxSizeMB: (MAX_SIZE_KB - 10) / 1024,
                            maxWidthOrHeight: 1920,
                            useWebWorker: true,
                            initialQuality: 0.95
                        });
                        if (oProcessedFile.size > iMaxSizeBytes) {
                            throw new Error(oCurrentFile.name + " could not be compressed below 400 KB.");
                        }
                    }

                    var sBase64 = await new Promise(function (resolve, reject) {
                        var oReader = new FileReader();
                        oReader.onload = function () {
                            resolve(oReader.result.split(",")[1]);
                        };
                        oReader.onerror = reject;
                        oReader.readAsDataURL(oProcessedFile);
                    });

                    var sFileName = sBaseName + " " + (iMaxNamedSuffix + j + 1);
                    aAdded.push({
                        key: sFileName,
                        name: sFileName,
                        type: oProcessedFile.type || oCurrentFile.type,
                        content: sBase64,
                        source: "new",
                        originalFilename: oCurrentFile.name
                    });
                }

                oImagesModel.setData(aImages.concat(aAdded));
            } catch (err) {
                oImagesModel.setData(aImages);
                MessageToast.show(err.message || this.getView().getModel("i18n").getResourceBundle().getText("failedProcessImage"));
            } finally {
                this._bSupportImageProcessing = false;
                oEvent.getSource().clear();
            }
        },

        _yieldForRender: function () {
            return new Promise(function (resolve) {
                window.requestAnimationFrame(function () {
                    window.requestAnimationFrame(function () {
                        resolve();
                    });
                });
            });
        },

        onMPSupportImagePress: function (oEvent) {
            var oCtx = oEvent.getSource().getBindingContext("MP_SupportImages");
            var oImage = oCtx && oCtx.getObject();

            if (!oImage || !oImage.content) {
                MessageToast.show(this.i18nModel.getText("Imagenotavailableforpreview"));
                return;
            }

            this._previewSupportImage(oImage.content, oImage.type, oImage.name);
        },

        onMPSupportImageRemove: function (oEvent) {
            var oCtx = oEvent.getSource().getBindingContext("MP_SupportImages");
            var sKey = oCtx && oCtx.getProperty("key");
            if (!sKey) {
                return;
            }
            var oImagesModel = this.getView().getModel("MP_SupportImages");
            var aImages = (oImagesModel.getData() || []).filter(function (image) {
                return image.key !== sKey;
            });
            oImagesModel.setData(aImages);
            MessageToast.show(this.i18nModel.getText("ImageremovedSavetherequesttoapplythechange"));
        },

        _previewSupportImage: async function (oContent, sMimeType, sFileName) {
            var sBase64 = this._normalizeSupportBase64(oContent);
            if (!sBase64) {
                MessageToast.show(this.i18nModel.getText("Imagenotavailableforpreview"));
                return;
            }

            var sType = sMimeType || "";
            if (sBase64.indexOf("iVB") === 0) {
                sType = "image/png";
            } else if (sBase64.indexOf("/9j") === 0) {
                sType = "image/jpeg";
            } else if (sBase64.indexOf("UklGR") === 0) {
                sType = "image/webp";
            }
            if (sType.indexOf("image/") !== 0) {
                sType = "image/png";
            }

            this._previewDocument({
                File: sBase64,
                FileType: sType,
                FileName: sFileName || "Image Preview"
            });
        },

        _normalizeSupportBase64: function (oValue) {
            if (!oValue) {
                return "";
            }
            var sBase64 = this._fileToBase64(oValue).replace(/\s/g, "");
            for (var i = 0; i < 5; i++) {
                if (sBase64.indexOf("iVB") === 0 || sBase64.indexOf("/9j") === 0 || sBase64.indexOf("UklGR") === 0) {
                    return sBase64;
                }
                try {
                    sBase64 = atob(sBase64);
                } catch (e) {
                    break;
                }
            }
            return sBase64;
        },

        _removeEmptySupportPhotoSlots: function (oData) {
            [1, 2, 3].forEach(function (i) {
                if (!oData["Photo" + i]) {
                    delete oData["Photo" + i];
                    delete oData["Photo" + i + "Name"];
                    delete oData["Photo" + i + "Type"];
                }
            });
            return oData;
        },

        onMPSupportSubmit: async function () {
            var oView = this.getView();
            var oSupportModel = oView.getModel("MP_SupportModel").getData();
            var sTicketID = oSupportModel.TicketID || "";
            var bIsEdit = !!sTicketID;

            var bValid = (
                utils._LCvalidateMandatoryField(this.byId("MPSR_id_IssueName"), "ID") &&
                utils._LCstrictValidationComboBox(this.byId("MPSR_id_IssueType"), "ID") &&
                utils._LCvalidateMandatoryField(this.byId("MPSR_id_IssueDescription"), "ID")
            );
            if (!bValid) {
                MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                return;
            }

            var aListData = oView.getModel("MP_SupportImages").getData() || [];
            if (aListData.some(function (image) {
                return image.source === "processing";
            })) {
                MessageToast.show(this.i18nModel.getText("Pleasewaitimagesarestillbeingprocessed"));
                return;
            }

            var aImages = aListData.filter(function (image) {
                return image.source !== "processing";
            });
            var aExisting = aImages.filter(function (image) {
                return image.source === "existing";
            });
            var aNew = aImages.filter(function (image) {
                return image.source === "new";
            });

            var aSlots = aImages.slice(0, 3).map(function (image) {
                return {
                    content: image.source === "existing" ? this._fileToBase64(image.content) : image.content,
                    name: image.name,
                    type: image.type
                };
            }.bind(this));

            var oPhotoPayload = {
                Photo1: "", Photo1Name: "", Photo1Type: "",
                Photo2: "", Photo2Name: "", Photo2Type: "",
                Photo3: "", Photo3Name: "", Photo3Type: ""
            };
            aSlots.forEach(function (oSlot, index) {
                var i = index + 1;
                oPhotoPayload["Photo" + i] = oSlot.content || "";
                oPhotoPayload["Photo" + i + "Name"] = oSlot.name || "";
                oPhotoPayload["Photo" + i + "Type"] = oSlot.type || "";
            });

            var oContext = await this._getSupportUserContext();
            var sTodayDate = new Date().toISOString().split("T")[0];

            var oData = Object.assign({
                IssueName: oSupportModel.IssueName,
                IssueType: oSupportModel.IssueType,
                IssueDescription: oSupportModel.IssueDescription,
                RaisedBy: oContext.UserName || oSupportModel.RaisedBy,
                Email: oContext.Email || oSupportModel.Email,
                UserID: oContext.UserID || oSupportModel.UserID,
                CreatedDate: sTodayDate,
                Status: "Open"
            }, oPhotoPayload);

            this.getBusyDialog();
            try {
                if (bIsEdit) {
                    var oEditData = Object.assign({}, oData);
                    oEditData.TicketID = sTicketID;
                    delete oEditData.CreatedDate;
                    delete oEditData.Status;

                    if (!this._bSupportImagesLoaded) {
                        this._removeEmptySupportPhotoSlots(oEditData);
                    } else {
                        var bImagesChanged = aNew.length > 0 ||
                            aExisting.length !== (this._iExistingSupportImageCount || 0);
                        if (!bImagesChanged) {
                            [1, 2, 3].forEach(function (i) {
                                delete oEditData["Photo" + i];
                                delete oEditData["Photo" + i + "Name"];
                                delete oEditData["Photo" + i + "Type"];
                            });
                        }
                    }

                    await this.ajaxUpdateWithJQuery("HM_Support", {
                        data: oEditData,
                        filters: {
                            TicketID: sTicketID
                        }
                    });
                    MessageToast.show(this.i18nModel.getText("Supportrequestupdatedsuccessfully"));
                } else {
                    await this.ajaxCreateWithJQuery("HM_Support", {
                        data: oData
                    });
                    MessageToast.show(this.i18nModel.getText("Supportrequestsubmittedsuccessfully"));
                }

                this.onMPSupportDialogCancel();

                if (!bIsEdit) {
                    this._openRaisedSupportTab();
                }
                await this._loadSupportTickets(true);
            } catch (err) {
                console.error("Error saving support request", err);
                MessageToast.show(err?.message || err?.responseText ||
                    (bIsEdit ? this.getView().getModel("i18n").getResourceBundle().getText("errorWhileUpdating") : this.getView().getModel("i18n").getResourceBundle().getText("errorWhileSubmitting")));
            } finally {
                this.closeBusyDialog();
            }
        },

        _openRaisedSupportTab: function () {
            var oProfileModel = this.getView().getModel("profileData");
            if (oProfileModel) {
                oProfileModel.setProperty("/selectedTab", "Raised Support");
            }
            var oTabBar = this.byId("idMyBookingsTabHeader");
            if (oTabBar) {
                oTabBar.setSelectedKey("Raised Support");
            }
        },

        _loadSupportTickets: async function (bSilent) {
            var oProfileModel = this.getView().getModel("profileData");
            if (!oProfileModel) {
                return;
            }

            var oContext = await this._getSupportUserContext();
            var sEmail = oContext.Email || "";
            if (!sEmail) {
                if (!bSilent) {
                    MessageToast.show(this.i18nModel.getText("Emailnotfound"));
                }
                return;
            }

            try {
                if (!bSilent) {
                    this.getBusyDialog();
                }
                var oResp = await this.ajaxReadWithJQuery("HM_Support", {
                    Email: sEmail
                });

                var aRaw = Array.isArray(oResp && oResp.data) ? oResp.data :
                    (oResp && oResp.data ? [oResp.data] :
                        (Array.isArray(oResp && oResp.SupportData) ? oResp.SupportData : []));

                var aTickets = aRaw.map(function (ticket) {
                    return {
                        TicketID: ticket.TicketID || "",
                        IssueName: ticket.IssueName || "",
                        IssueType: ticket.IssueType || "",
                        IssueDescription: ticket.IssueDescription || "",
                        RaisedBy: ticket.RaisedBy || "",
                        Email: ticket.Email || "",
                        CreatedDate: ticket.CreatedDate || "",
                        ResolvedDate: ticket.ResolvedDate || "",
                        ResolvedDescription: ticket.ResolvedDescription || "",
                        Status: ticket.Status || ""
                    };
                });

                oProfileModel.setProperty("/supportTickets", aTickets);
                oProfileModel.setProperty("/supportCount", aTickets.length);
                oProfileModel.updateBindings(true);
            } catch (err) {
                console.error("Error loading support tickets", err);
                if (!bSilent) {
                    MessageToast.show(err?.message || err?.responseText || this.getView().getModel("i18n").getResourceBundle().getText("errorLoadingSupport"));
                }
            } finally {
                if (!bSilent) {
                    this.closeBusyDialog();
                }
                this._updateRowCount();
            }
        },

        onExit: function () {
            if (this._oComplaintDialog) {
                this._oComplaintDialog.destroy();
                this._oComplaintDialog = null;
            }
            if (this.UD_Dialog) {
                this.UD_Dialog.destroy();
                this.UD_Dialog = null;
            }
            if (this._oPreviewDialog) {
                this._oPreviewDialog.destroy();
                this._oPreviewDialog = null;
            }
            if (this._oSupportRequestDialog) {
                this._oSupportRequestDialog.destroy();
                this._oSupportRequestDialog = null;
            }
            if (this._oSupportImageDialog) {
                this._oSupportImageDialog.destroy();
                this._oSupportImageDialog = null;
            }
            if (this._oDeactivateDialog) {
                this._oDeactivateDialog.destroy();
                this._oDeactivateDialog = null;
            }
            if (this._oProfilePreviewDialog) {
                this._oProfilePreviewDialog.destroy();
                this._oProfilePreviewDialog = null;
            }
            if (this.oCameraDialog) {
                this._StopCamera();
                this.oCameraDialog.destroy();
                this.oCameraDialog = null;
            }
        },

        getGroupHeader: function (oGroup) {
            return this.getStyledGroupHeader(oGroup);
        },

        onNavBack: function () {
            this.getOwnerComponent().getRouter().navTo("TilePage");
        },

        onLogPress: function () {
            this.CommonLogoutFunction();
        }
    });
});
