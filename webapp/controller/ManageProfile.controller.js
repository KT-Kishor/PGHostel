sap.ui.define([
    "./BaseController",
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/Fragment",
    "sap/m/MessageBox",
    "../model/formatter",
    "../utils/validation",
], function (BaseController, Controller, MessageToast, JSONModel, Fragment, MessageBox, Formatter, utils) {
    "use strict";
    return BaseController.extend("sap.ui.com.project1.controller.ManageProfile", {
        Formatter: Formatter,
        onInit: function () {
            const oView = this.getView();
            // Login form model
            oView.setModel(new JSONModel({
                fullname: "",
                Email: "",
                Mobileno: "",
                password: "",
                comfirmpass: ""
            }), "LoginMode");

            // Edit / Save state model
            oView.setModel(new JSONModel({
                isEditMode: false
            }), "saveModel");

            // Logged-in user
            const oUserModel = sap.ui.getCore().getModel("LoginModel");
            this._oLoggedInUser = oUserModel ? oUserModel.getData() : {};

            this.getView().setModel(new JSONModel({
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
            }), "complaintTemp");

            this.getView().setModel(new JSONModel({
                mode: "CREATE"
            }), "viewModel");

            // Acknowledgement state for the Deactivate Account dialog
            this.getView().setModel(new JSONModel({
                acknowledged: false
            }), "deactivateModel");

            // Request Support dialog state. RaisedBy/Email are captured from
            // HM_Login, never typed by the user. TicketID is empty for a new
            // ticket and carries the primary key when editing.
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

            // Single image list of the Request Support dialog. It holds the
            // photos already stored on the edited ticket (HM_Supportdata ->
            // Photo1..Photo3) and the newly picked files together, so both show
            // up in one section. Each entry: { key, name, type, content, source }
            // where source is "existing" or "new".
            this.getView().setModel(new JSONModel([]), "MP_SupportImages");

            // Initial profile state so visibility bindings (isEditMode / selectedTab)
            // resolve from the very first render and no edit form or extra tables flash
            this.getView().setModel(new JSONModel({
                isEditMode: false,
                isLoading: true,
                selectedTab: "Booking History",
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
                hasAssignedBooking: false
            }), "profileData");

            var today = new Date();
            // var maxDate = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
            var oDateModel = new sap.ui.model.json.JSONModel();
            oDateModel.setData({
                // maxDate: maxDate,
                focusedDate: new Date(2000, 0, 1),
                minDate: new Date(1950, 0, 1),
                maxdate: new Date()
            });
            this.getView().setModel(oDateModel, "controller");

            // Router matched
            this.getOwnerComponent().getRouter().getRoute("RouteManageProfile").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function () {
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
        this.getView().byId("id_languageBtn").setText(sLanguageText);

            var oProfileModel = this.getView().getModel("profileData");
            if (oProfileModel) {
                oProfileModel.setProperty("/isEditMode", false);
                // Show the shimmer skeleton right away while the profile loads.
                oProfileModel.setProperty("/isLoading", true);
                this._setProfileLoading(true);
            }

            this._originalProfileData = null;

            // HM_Login identity used for support tickets is re-read per visit.
            this._oSupportUserContext = null;

            this.clearProfileValueStates();
            this.clearGlobalSearch();
            this._ViewDatePickersReadOnly(["id_dob1"], this.getView());

            this.getBusyDialog();
            await this.commonLoginFunction("ManageProfile");
            await this.ManageData();
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();

            var model = new JSONModel({});
            this.getView().setModel(model, "Member")
        },
        MPonAddressChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent.getSource(), "ID");
        },

        onChangeSalutation: function (oEvent) {
            const oSalutation = oEvent.getSource();
            const sKey = oSalutation.getSelectedKey();

            // Gender control from the same view
            const oGender = this.byId("id_gender1");

            if (!oGender) {
                console.error(this.i18nModel.getText("nogenderselect"));
                return;
            }

            // Reset gender
            oGender.setSelectedKey("");
            oGender.setEnabled(true);

            // Auto-select based on salutation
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
        clearProfileValueStates: function () {
            const aControls = [
                "id_Name1",
                "id_mail1",
                "id_dob1",
                "id_country1",
                "id_state1",
                "id_city1",
                "id_std1",
                "id_phone1",
                "id_gender1",
                "id_address1"
            ];

            aControls.forEach(function (sId) {
                const oControl = this.byId(sId);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState(sap.ui.core.ValueState.None);
                }
            }.bind(this));
        },
        ManageData: async function () {
            // always read current user from models instead of relying solely on cached variable
            let oUser = this.getView().getModel("LoginModel")?.getData() ||
                this.getOwnerComponent().getModel("UserModel")?.getData() ||
                this._oLoggedInUser || {};
            // update cached copy so future calls are consistent
            this._oLoggedInUser = oUser;
            let fullUserData = {};

            try {
                if (!oUser || !oUser.UserID) {
                    oUser = this.getOwnerComponent().getModel("UserModel")?.getData();
                }
                const sUserID = oUser.UserID || oUser.EmployeeID;
                fullUserData = oUser;
                const oTempModel = new JSONModel({
                    bookings: [],
                    Payments: [],
                    Members: [],
                    isEditMode: false,
                    isLoading: true,
                    selectedTab: "Booking History"
                });

                this.getView().setModel(oTempModel, "profileData");
                this.byId("id_tabBar1").setSelectedKey("Booking History");

                const filter = {
                    UserID: sUserID
                }
                const response = await this.ajaxReadWithJQuery("CustomerAndPayment", filter);
                const aBookings = response?.BookingData || [];
                const mBranchGSTData = await this._loadBookingBranchGSTData(aBookings);

                const aBranchComboData = this._prepareBranchComboData(aBookings);
                const aAssignedRoomData = this._prepareAssignedRoomData(aBookings);
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                const aBookingData = aBookings.map(booking => this._normalizeBookingData(booking, mBranchGSTData));
                const hasAssignedBooking = aBookings.some(b =>
                    b.Status && b.Status.toLowerCase() === "assigned"
                );

                const oProfileModel = new JSONModel({
                    ...fullUserData,
                    isEditMode: false,
                    isLoading: false,
                    photo: oUser.FileContent ? "data:image/png;base64," + oUser.FileContent : "",
                    initials: oUser.UserName ? oUser.UserName.charAt(0).toUpperCase() : "",
                    name: oUser.UserName || "",
                    UserID: oUser.UserID,
                    Salutation: oUser.Salutation,
                    email: oUser.EmailID || "",
                    phone: oUser.MobileNo || "",
                    dob: oUser.DateofBirth || "",
                    gender: oUser.Gender || "",
                    address: oUser.Address || "",
                    State: oUser.State,
                    Country: oUser.Country,
                    City: oUser.City,
                    stdCode: oUser.STDCode,
                    branchCode: oUser.BranchCode,
                    role: oUser.Role,
                    type: oUser.Type || "",
                    BranchCombo: aBranchComboData,
                    AsgnRoomNo: aAssignedRoomData,
                    selectedBranchCode: "",
                    hasAssignedBooking: hasAssignedBooking,
                    bookings: aBookingData,
                    bookingCount: aBookingData.length,
                    selectedTab: "Booking History",
                    aCustomers: aBookingData.map(booking => ({
                        BookingID: booking.BookingID,
                        customerName: booking.customerName
                    })),
                    facility: [],
                });
                this.getView().setModel(oProfileModel, "profileData");
                oProfileModel.refresh(true);
                // this._prepareBranchComboData()
                this._applyCountryStateCityFilters();

                setTimeout(() => {
                    this._updateRowCount();
                }, 0);

                oProfileModel.setProperty("/isEditMode", false);

            } catch (err) {
                const oProfileModel = new sap.ui.model.json.JSONModel({
                    ...fullUserData,
                    isLoading: false,
                    photo: oUser.FileContent ? "data:image/png;base64," + oUser.FileContent : "",
                    initials: oUser.UserName ? oUser.UserName.charAt(0).toUpperCase() : "",
                    name: oUser.UserName || "",
                    email: oUser.EmailID || "",
                    phone: oUser.MobileNo || "",
                    dob: oUser.DateofBirth || "",
                    gender: oUser.Gender || "",
                    address: oUser.Address || "",
                    bookings: [],
                    aCustomers: [],
                    hasAssignedBooking: false,
                });
                this.getView().setModel(oProfileModel, "profileData");
                this._applyCountryStateCityFilters();
                oProfileModel.setProperty("/isEditMode", false);
            } finally {
                // Always drop the shimmer once loading settles (success or error).
                const oCurrentProfileModel = this.getView().getModel("profileData");
                if (oCurrentProfileModel) {
                    oCurrentProfileModel.setProperty("/isLoading", false);
                }
                this._setProfileLoading(false);
                this.closeBusyDialog();
            }
        },

        _setProfileLoading: function (bLoading) {
            const aForms = [
                this.byId("id_profileDisplayForm"),
                this.byId("id_profileEditForm")
            ];
            const oBookingTable = this.byId("Id_ProfileaTable1");
            const oAvatarShimmer = this.byId("id_avatarShimmer");

            // A pending fade cleanup must never fire over a new loading phase.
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

            // Fade phase: the shimmer veils melt away over ~500ms and reveal
            // the freshly bound values underneath, instead of snapping.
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

        _formatDisplayDate: function (sDate) {
            if (!sDate) {
                return "";
            }

            const oDate = new Date(sDate);
            if (isNaN(oDate.getTime())) {
                return "";
            }

            return oDate.toLocaleDateString("en-GB");
        },

        _getBookingGroup: function (booking) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const startDate = booking.StartDate ? new Date(booking.StartDate) : null;
            const endDate = booking.EndDate ? new Date(booking.EndDate) : null;

            if (startDate) {
                startDate.setHours(0, 0, 0, 0);
            }

            if (endDate) {
                endDate.setHours(0, 0, 0, 0);
            }

            if (booking.Status === "Cancelled") {
                return "Cancelled";
            }

            if (booking.Status === "Completed") {
                return "Completed";
            }

            if (booking.Status === "New" || booking.Status === "Assigned" || booking.Status === "Confirmed") {
                if (startDate && endDate && startDate <= today && endDate >= today) {
                    return "Ongoing";
                }

                if (startDate && startDate > today) {
                    return "Upcoming";
                }
            }

            if (booking.Status === "Rejected") {
                return "Rejected";
            }

            return "Others";
        },

        _loadBookingBranchGSTData: async function (aBookings) {
            const aBranchIDs = [...new Set((aBookings || []).map(booking =>
                String(booking.BranchCode || "").trim()
            ).filter(Boolean))];
            const aBranchResponses = await Promise.all(aBranchIDs.map(async sBranchID => {
                let oBranch = {};

                try {
                    const oResponse = await this.ajaxReadWithJQuery("HM_BranchData", {
                        BranchID: sBranchID
                    });
                    const aBranches = Array.isArray(oResponse?.data) ? oResponse.data : (oResponse?.data ? [oResponse.data] : []);
                    oBranch = aBranches.find(branch => branch.BranchID === sBranchID) || aBranches[0] || {};
                } catch (oError) {
                    console.error("Unable to load GST data for branch " + sBranchID, oError);
                }

                return [sBranchID, oBranch];
            }));

            return Object.fromEntries(aBranchResponses);
        },

        _calculateBookingAmount: function (booking, oBranchData) {
            let GSTValue = 0;
            const sGSTType = String(oBranchData?.Type || "").trim().toUpperCase();
            const fGSTValue = Number(oBranchData?.Value || 0);

            if (sGSTType === "IGST") {
                GSTValue = fGSTValue / 100;
            } else if (sGSTType === "CGST/SGST") {
                GSTValue = (fGSTValue + fGSTValue) / 100;
            }

            const roomPrice = Number(booking.TotalRoomprice || 0);
            const facilityPrice = Number(booking.FacilityPrice || 0);
            const discount = Number(booking.Discount || 0);

            const amount = ((roomPrice + facilityPrice) - discount) * (1 + GSTValue);

            return amount.toString();
        },

        _normalizeBookingData: function (booking, mBranchGSTData) {
            const sCustomerName = [
                booking.Salutation || "",
                booking.CustomerName || ""
            ].join(" ").trim();
            const sBranchCode = String(booking.BranchCode || "").trim();
            const oBranchData = mBranchGSTData?.[sBranchCode] || {};

            return {
                bookingGroup: this._getBookingGroup(booking),

                customerName: sCustomerName,
                BookingID: booking.BookingID?.toString() || "",
                MemberID: booking.MemberID || "",
                CustomerName: booking.CustomerName || "",

                BookingDate: this._formatDisplayDate(booking.BookingDate),
                BookingDateSort: booking.BookingDate ? new Date(booking.BookingDate).getTime() : 0,

                Startdate: this._formatDisplayDate(booking.StartDate),
                StartDate: booking.StartDate || "",
                EndDate: this._formatDisplayDate(booking.EndDate),

                room: booking.BedType || booking.RoomName || booking.RoomNumber || booking.RoomNo || "",
                RoomNo: String(booking.RoomNo || "").trim(),

                amount: this._calculateBookingAmount(booking, oBranchData),
                currency: booking.Currency || "INR",
                status: booking.Status || booking.BookingStatus || "",
                BranchCode: sBranchCode,
                BranchName: oBranchData.Name || sBranchCode,
                PropertyType: String(oBranchData.PropertyType || "").trim(),
                GSTIN: oBranchData.GSTIN || "",
                GSTType: oBranchData.Type || "",
                GSTValue: oBranchData.Value || 0
            };
        },

        _applyCountryStateCityFilters: function () {

            const oModel = this.getView().getModel("profileData");
            if (!oModel) return;

            const oCountryCB = this.byId("id_country1");
            const oStateCB = this.byId("id_state1");
            const oSourceCB = this.byId("id_city1");

            const sCountry = oModel.getProperty("/Country") || "";
            const sState = oModel.getProperty("/State") || "";
            const sSource = oModel.getProperty("/City") || "";

            // Reset all filters
            oStateCB.getBinding("items")?.filter([]);
            oSourceCB.getBinding("items")?.filter([]);

            if (sCountry) {
                // Find countryCode by name
                const aCountryData = this.getView().getModel("CountryModel").getData();
                const oCountryObj = aCountryData.find(c => c.countryName === sCountry);

                if (oCountryObj) {
                    const sCountryCode = oCountryObj.code;

                    // Filter States by Country
                    oStateCB.getBinding("items")?.filter([
                        new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
                    ]);

                    if (sState) {
                        // Filter Cities by State + Country
                        const aFilters = [
                            new sap.ui.model.Filter("stateName", sap.ui.model.FilterOperator.EQ, sState),
                            new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
                        ];
                        oSourceCB.getBinding("items")?.filter(aFilters);
                    }
                }
            }

            // Ensure values are set back in UI
            oCountryCB.setValue(sCountry);
            oStateCB.setValue(sState);
            oSourceCB.setValue(sSource);
        },

        onNavBack: function () {
            const oUser = this._oLoggedInUser;
            const oUIModel = this.getOwnerComponent().getModel("UIModel");

            if (oUser && oUser.UserID) {
                oUIModel.setProperty("/isLoggedIn", true);
            } else {
                oUIModel.setProperty("/isLoggedIn", false);
            }
            this.clearProfileValueStates();
            this.clearGlobalSearch();
            var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            oRouter.navTo("RouteHostel");
        },

        /**
         * Opens the header actions popover under the profile menu button.
         * The popover is declared in a fragment instead of the view because
         * the XML view template treats a root-level <dependents> element as
         * a control class and tries to load "sap/m/dependents.js".
         * A plain sap.m.Popover is used instead of a MenuButton because
         * MenuButton renders its menu as a full-screen dialog on phones,
         * while this stays a compact popover on every device.
         */
        onPressProfileMenu: function (oEvent) {
            const oProfileModel = this.getView().getModel("profileData");

            // In edit mode the header button doubles as the Save button, so
            // there is no menu to open; the icon returns to the menu once
            // saving flips /isEditMode back to false.
            if (oProfileModel && oProfileModel.getProperty("/isEditMode")) {
                this._closeProfileMenu();
                this.onEditSaveProfile();
                return;
            }

            const oAnchor = oEvent.getSource();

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
            const oPopover = this._oProfileMenuPopover;
            if (oPopover && oPopover.isOpen()) {
                oPopover.close();
            }
        },

        onProfileMenuEdit: function () {
            // The item is rendered as Inactive while the profile loads;
            // ignore the press so no edit mode opens on an empty model.
            const oProfileModel = this.getView().getModel("profileData");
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

        onPreviewProfilePhoto: function () {
            const oProfileModel = this.getView().getModel("profileData");
            const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            let sPhoto = oProfileModel.getProperty("/photo");
            if (!sPhoto) {
                sap.m.MessageToast.show(this.i18nModel.getText("noProfilePhotoAvailable"));
                return;
            }

            if (!sPhoto.startsWith("data:image")) {
                sPhoto = "data:image/png;base64," + sPhoto;
            }

            // 1) Update global model (this is the key line)
            oLoginModel.setProperty("/Photo", sPhoto);

            oProfileModel.setProperty("/photo", sPhoto);
            if (!this._oProfilePreviewDialog) {
                // A raw <img> is used instead of sap.m.Image: sap.m.Image renders
                // a span with a background image, so it never takes the photo's
                // own size and the dialog ended up wider than the photo.
                this._oProfilePreviewImage = new sap.ui.core.HTML({
                    id: this.getView().createId("previewProfileImage"),
                    content: ""
                }).addStyleClass("previewPhotoContain");

                this._oProfilePreviewDialog = new sap.m.Dialog({
                    title: this.i18nModel.getText("profilePhoto"),
                    // Let the image define both dimensions so the dialog matches
                    // the photo's aspect ratio exactly.
                    contentWidth: "auto",
                    contentHeight: "auto",
                    verticalScrolling: false,
                    content: this._oProfilePreviewImage,
                    beginButton: new sap.m.Button({
                        text: this.i18nModel.getText("close"),
                        press: () => this._oProfilePreviewDialog.close()
                    }).addStyleClass("myUnifiedBtn")
                }).addStyleClass("previewPhotoDialog");
                this.getView().addDependent(this._oProfilePreviewDialog);
            }

            // Refresh localized strings every open so a language switch
            // while the dialog is already cached still takes effect.
            if (this._oProfilePreviewDialog) {
                this._oProfilePreviewDialog.setTitle(this.i18nModel.getText("profilePhoto"));
                const oBeginBtn = this._oProfilePreviewDialog.getBeginButton();
                if (oBeginBtn) {
                    oBeginBtn.setText(this.i18nModel.getText("close"));
                }
            }

            // Data URLs contain no quotes or markup, so they are safe to inline.
            this._oProfilePreviewImage.setContent(
                "<img class='previewPhotoImg' src='" + sPhoto + "' alt='' />"
            );
            this._oProfilePreviewDialog.open();
        },

        onPressAvatarEdit: function (oEvent) {
            if (!this._oAvatarMenuPopover) {
                // Same List/StandardListItem markup as the header popover
                // fragment, so both menus share one identical visual style.
                // A plain Popover keeps it anchored to the avatar on phones;
                // an ActionSheet would slide up as a full-width dialog.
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
            const oPopover = this._oAvatarMenuPopover;
            if (oPopover && oPopover.isOpen()) {
                oPopover.close();
            }
        },

        onTakePhoto: function () {
            this._closeAvatarMenu();

            if (!this.oCameraDialog) {
                sap.ui.core.Fragment.load({
                    name: "sap.ui.com.project1.fragment.SelfieCam",
                    controller: this,
                }).then(
                    function (oDialog) {
                        this.oCameraDialog = oDialog;
                        this.getView().addDependent(this.oCameraDialog);
                        this.oCameraDialog.attachAfterOpen(this._StartCamera.bind(this));
                        this.oCameraDialog.attachAfterClose(this._StopCamera.bind(this));
                        this.oCameraDialog.open();
                    }.bind(this)
                );
            } else {
                this.oCameraDialog.open();
            }
        },

        onUploadPhoto: function () {
            this._closeAvatarMenu();

            const uploader = this.byId("id_fileUploaderAvatar1");
            if (!uploader) return;

            setTimeout(() => {
                const oInput = uploader.getFocusDomRef();
                if (!oInput) return;

                uploader.clear();
                uploader.setValue("");
                oInput.value = "";
                oInput.accept = "image/*";
                oInput.capture = ""; // remove camera request → gallery
                oInput.click();
            }, 200);
        },

        onAvatarFileSelected: async function (oEvent) {
            const file = oEvent.getParameter("files")[0];
            if (!file) return;

            const MAX_SIZE_KB = 400;
            const iMaxSizeBytes = MAX_SIZE_KB * 1024;
            const isImage = file.type.startsWith("image/");
            let processedFile = file;

            if (file.size > iMaxSizeBytes) {
                if (!isImage) {
                    sap.m.MessageToast.show(this.i18nModel.getText("Pleaseuploadafileunder400KB"));
                    oEvent.getSource().clear();
                    return;
                }

                if (typeof imageCompression === "undefined") {
                    sap.m.MessageToast.show(this.i18nModel.getText("Compressionlibrarynotavailable"));
                    oEvent.getSource().clear();
                    return;
                }

                const oAvatar = this.byId("id_profileAvatar");
                if (oAvatar) {
                    oAvatar.setBusy(true);
                }

                this.getBusyDialog();

                try {
                    const options = {
                        maxSizeMB: (MAX_SIZE_KB - 10) / 1024,
                        maxWidthOrHeight: 1920,
                        useWebWorker: true,
                        initialQuality: 0.95
                    };
                    processedFile = await imageCompression(file, options);

                    if (processedFile.size > iMaxSizeBytes) {
                        sap.m.MessageToast.show(this.i18nModel.getText("fileCompressionFailed", [file.name]));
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

            const reader = new FileReader();
            reader.onload = async (e) => {
                const fullDataURL = e.target.result;
                const base64 = fullDataURL.split(",")[1];

                const oModel = this.getView().getModel("profileData");
                const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
                oModel.setProperty("/photo", fullDataURL);
                oLoginModel.setProperty("/Photo", fullDataURL);
                await this.updateUserPhoto({
                    fileName: processedFile.name || file.name,
                    fileType: processedFile.type || file.type,
                    fileContent: base64
                });
            };
            reader.readAsDataURL(processedFile);
        },

        onRemovePhoto: async function () {
            this._closeAvatarMenu();

            const oModel = this.getView().getModel("profileData");
            const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            const initials = oModel.getProperty("/initials");

            oModel.setProperty("/photo", "");
            oModel.setProperty("/initials", initials);

            oLoginModel.setProperty("/Photo", "");
            await this.updateUserPhoto({
                fileName: "",
                fileType: "",
                fileContent: ""
            });
        },

        _StartCamera: function () {
            var oVideo = document.getElementById("video");
            if (!oVideo) return;

            // Create segmentation instance only once
            if (!this.selfieSegmentation) {
                this.selfieSegmentation = new SelfieSegmentation({
                    locateFile: (file) => {
                        return `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`;
                    },
                });

                this.selfieSegmentation.setOptions({
                    modelSelection: 1, // 0 = general, 1 = landscape
                });

                // Store segmentation results
                this.latestSegmentation = null;
                this.selfieSegmentation.onResults((results) => {
                    this.latestSegmentation = results;
                });
            }

            // Always create a new Camera instance when starting.
            // A square capture size keeps the 1:1 preview free of cropping;
            // the camera returns the closest supported resolution.
            this.camera = new Camera(oVideo, {
                onFrame: async () => {
                    await this.selfieSegmentation.send({
                        image: oVideo
                    });
                },
                width: 640,
                height: 640,
            });
            this.camera.start();
        },

        _StopCamera: function () {
            if (this.camera) {
                this.camera.stop();
                this.camera = null;
            }
            if (this._cameraStream) {
                this._cameraStream.getTracks().forEach((track) => track.stop());
                this._cameraStream = null;
            }
            var oVideo = document.getElementById("video");
            if (oVideo) {
                oVideo.srcObject = null;
            }
        },

        IC_onCapturePress: function () {
            var oVideo = document.getElementById("video");

            if (!oVideo || !this.latestSegmentation) return;

            const oCanvas = document.createElement("canvas");
            const oContext = oCanvas.getContext("2d");

            // Centre-crop the frame to a square. The camera may return 4:3, and
            // keeping the full frame stored dead white space beside the subject
            // (visible as side margins in the preview and the avatar).
            const iFrameWidth = oVideo.videoWidth;
            const iFrameHeight = oVideo.videoHeight;
            const iSide = Math.min(iFrameWidth, iFrameHeight);
            const iSourceX = (iFrameWidth - iSide) / 2;
            const iSourceY = (iFrameHeight - iSide) / 2;

            oCanvas.width = iSide;
            oCanvas.height = iSide;

            oContext.fillStyle = "white";
            oContext.fillRect(0, 0, iSide, iSide);

            oContext.drawImage(
                oVideo,
                iSourceX, iSourceY, iSide, iSide,
                0, 0, iSide, iSide
            );

            const mask = this.latestSegmentation.segmentationMask;
            oContext.globalCompositeOperation = "destination-in";
            oContext.drawImage(
                mask,
                iSourceX, iSourceY, iSide, iSide,
                0, 0, iSide, iSide
            );
            oContext.globalCompositeOperation = "destination-over";
            oContext.fillStyle = "white";
            oContext.fillRect(0, 0, iSide, iSide);
            oContext.globalCompositeOperation = "source-over";

            var base64Image = oCanvas.toDataURL("image/png");
            var mimeType = "image/png";
            var imageName = "captured_image.png";

            // remove base64 prefix
            var rawBase64 = base64Image.replace(`data:${mimeType};base64,`, "");

            var oModel = this.getView().getModel("profileData");
            const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            oModel.setProperty("/fileName", imageName);
            oModel.setProperty("/fileType", mimeType);
            oModel.setProperty("/fileContent", rawBase64);

            // Add this to update UI avatar
            oModel.setProperty("/photo", base64Image);
            oLoginModel.setProperty("/Photo", base64Image);

            // Upload to backend
            this.updateUserPhoto({
                fileName: imageName,
                fileType: mimeType,
                fileContent: rawBase64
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

        updateUserPhoto: async function ({
            fileName,
            fileType,
            fileContent
        }) {
            try {
                const sUserID = this._oLoggedInUser?.UserID;
                const payload = {
                    data: {
                        FileName: fileName,
                        FileType: fileType,
                        FileContent: fileContent
                    },
                    filters: {
                        UserID: sUserID
                    }
                };
                await this.ajaxUpdateWithJQuery("HM_Login", payload);
                this._oLoggedInUser.FileContent = fileContent;
                this._oLoggedInUser.Photo = "data:image/png;base64," + fileContent;

                const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
                if (oLoginModel) {
                    oLoginModel.setProperty("/Photo", fileContent ? "data:image/png;base64," + fileContent : "");
                    oLoginModel.setProperty("/FileContent", fileContent || "");
                }

                if (!fileContent) {
                    sap.m.MessageToast.show(this.i18nModel.getText("profilephotoremovedsuccessfully"));
                } else {
                    sap.m.MessageToast.show(this.i18nModel.getText("profilephotoupdatedsuccessfully"));
                }

            } catch (err) {
                console.error(err);
                sap.m.MessageToast.show(this.i18nModel.getText("failedtoUpdateProfilePhoto"));
            }
        },

        onUserlivechange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        onEmailliveChange: function (oEvent) {
            utils._LCvalidateEmail(oEvent);
        },

        onChangeDOB: function (oEventOrControl) {
            const oDP = (typeof oEventOrControl.getSource === "function") ? oEventOrControl.getSource() : oEventOrControl;
            if (!oDP) return false;
            const v = oDP.getDateValue();
            if (!v) {
                oDP.setValueState("Error");
                oDP.setValueStateText(this.i18nModel.getText("dateofBirthisRequired"));
                return false;
            }

            // Age validation (10–100)
            const today = new Date();
            let age = today.getFullYear() - v.getFullYear();
            const m = today.getMonth() - v.getMonth();

            if (m < 0 || (m === 0 && today.getDate() < v.getDate())) age--;

            if (age < 10 || age > 100) {
                oDP.setValueState("Error");
                oDP.setValueStateText(this.i18nModel.getText("agemustbebetween10and100years"));
                return false;
            }
            oDP.setValueState("None");

            const sDob =
                v.getFullYear() + "-" +
                String(v.getMonth() + 1).padStart(2, "0") + "-" +
                String(v.getDate()).padStart(2, "0");

            const oModel = this.getView().getModel("LoginMode");
            oModel.setProperty("/DateOfBirth", sDob);

            return true;
        },

        onAreaSelectionChange: function (oEvent) {
            utils._LCstrictValidationComboBox(oEvent.getSource(), "ID");

            const oRoomType = this.byId("id_Roomtype");
            const oSelectedItem = oEvent.getSource().getSelectedItem();

            if (oSelectedItem) {
                oRoomType.setEnabled(true);
            } else {
                oRoomType.setEnabled(true);
            }
        },

        onProfileDialogClose: function () {
            const oModel = this.getView().getModel("profileData");

            if (this._originalProfileData) {
                oModel.setData(this._originalProfileData);
            }

            oModel.setProperty("/isEditMode", false);

            //  IMPORTANT: clear old backup
            this._originalProfileData = null;
            this._oIdentitySnapshot = null;
        },

        _resetValidationStates: function () {
            const aControls = [
                "id_Name1",
                "id_mail1",
                "id_dob1",
                "id_country1",
                "id_state1",
                "id_city1",
                "id_phone1",
                "id_gender1",
                "id_address1"
            ];

            aControls.forEach((sId) => {
                const oControl = this.byId(sId);

                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                }

                if (oControl && oControl.setValueStateText) {
                    oControl.setValueStateText("");
                }
            });
        },

        _getMemberDialogFragmentId: function () {
            return this.getView().createId("MembereditDialog");
        },

        _getMemberDialogControl: function (sLocalId) {
            return sap.ui.getCore().byId(this._getMemberDialogFragmentId() + "--" + sLocalId);
        },

        _isSelfMember: function (sRelation) {
            return String(sRelation || "").trim().toLowerCase() === "self";
        },

        /**
         * Contact fields shown for the Self member come from the logged-in
         * user (HM_Login / LoginModel), same source as the profile section.
         */
        _getMemberLoginContact: function () {
            const oUser = this.getView().getModel("LoginModel")?.getData() ||
                this.getOwnerComponent().getModel("LoginModel")?.getData() ||
                this._oLoggedInUser || {};
            return {
                STDCode: oUser.STDCode || "",
                MobileNo: oUser.MobileNo || "",
                Address: oUser.Address || ""
            };
        },

        onPressAddMember: function () {

            if (!this.UD_Dialog) {
                var oView = this.getView();
                // Prefix the fragment id with the view id so the shared
                // Memberedit fragment gets its own global ids per controller.
                this.UD_Dialog = sap.ui.xmlfragment(
                    this._getMemberDialogFragmentId(),
                    "sap.ui.com.project1.fragment.Memberedit",
                    this
                );
                oView.addDependent(this.UD_Dialog);
            }

            this._mode = "CREATE";

            this.getView().getModel("viewModel")
                .setProperty("/mode", "CREATE");

            const sUserID = this.getView()
                .getModel("profileData")
                .getData().UserID;

            const sNewMemberID = this._generateMemberID();

            const oNewMember = {
                MemberID: sNewMemberID,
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

            this.getView().setModel(
                new sap.ui.model.json.JSONModel(oNewMember),
                "Member"
            );

            this._existingFileData = null;
            this._selectedFile = null;
            //  Reset UI fields
            this._getMemberDialogControl("idSelect").setSelectedKey("").setValueState("None");
            this._getMemberDialogControl("MM_id_MemberName").setValue("").setValueState("None");
            this._getMemberDialogControl("MemberDOB").setValue("").setValueState("None");
            this._getMemberDialogControl("MemberGenderCombo").setSelectedKey("").setValueState("None");
            this._getMemberDialogControl("MemberRelationCombo").setSelectedKey("").setValueState("None");
            this._getMemberDialogControl("idDocumentType").setSelectedKey("").setValueState("None");
            this._getMemberDialogControl("MM_id_FileUploader").setValue("").setValueState("None");
            this._getMemberDialogControl("MemberSTDCode").setValue("").setValueState("None");
            this._getMemberDialogControl("MemberMobileNo").setValue("").setMaxLength(18).setValueState("None");
            this._getMemberDialogControl("MemberAddress").setValue("").setValueState("None");

            this.UD_Dialog.open();
        },

        onEditMemberFromDialog: async function (oEvent) {

            if (!this.UD_Dialog) {
                var oView = this.getView();

                this.UD_Dialog = sap.ui.xmlfragment(
                    this._getMemberDialogFragmentId(),
                    "sap.ui.com.project1.fragment.Memberedit",
                    this
                );

                oView.addDependent(this.UD_Dialog);
            }

            this._mode = "UPDATE";

            this.getView().getModel("viewModel")
                .setProperty("/mode", "UPDATE");

            var oContext = oEvent.getSource()
                .getBindingContext("profileData");

            var oData = oContext.getObject();

            // The table row may not carry UserID, fall back to the profile.
            const sEditUserID = oData.UserID ||
                this.getView().getModel("profileData").getProperty("/UserID") ||
                "";

            // The member list is loaded without attachments, so the document
            // is fetched here, on demand, to keep UPDATE payloads intact.
            let oDoc = {};

            this.getBusyDialog();
            try {
                oDoc = await this._fetchMemberDocument(oData.MemberID);
            } catch (err) {
                MessageToast.show(this.getI18nText("BK_unableLoadMember"));
                return;
            } finally {
                this.closeBusyDialog();
            }

            const sDateOfBirth = String(oData.DateOfBirth || "");

            // A saved document record without actual file content (e.g. left
            // over from a previously rejected oversized upload) must not
            // pre-select the document type or show a file name. The dialog
            // opens as "no document" so a valid file can be uploaded.
            const bHasDocContent = !!(oDoc.Attachment || oDoc.File);
            const sDocType = bHasDocContent ? (oDoc.DocumentType || "") : "";
            const sDocName = bHasDocContent ? (oDoc.FileName || "") : "";
            const sDocFileType = bHasDocContent ? (oDoc.FileType || "") : "";
            const sDocContent = oDoc.Attachment || oDoc.File || "";

            this._existingFileData = {
                UserID: sEditUserID,
                DocumentType: sDocType
            };

            const bSelf = this._isSelfMember(oData.Relation);
            const oLoginContact = this._getMemberLoginContact();
            const sSTDCode = bSelf ? (oLoginContact.STDCode || oData.STDCode || "") : (oData.STDCode || "");
            const sMobileNo = bSelf ? (oLoginContact.MobileNo || oData.MobileNo || "") : (oData.MobileNo || "");
            const sAddress = bSelf ? (oLoginContact.Address || oData.Address || "") : (oData.Address || "");

            const oMemberData = {
                MemberID: oData.MemberID || "",
                UserID: sEditUserID,
                Salutation: oData.Salutation || "",
                Name: oData.Name || "",
                Relation: oData.Relation || "",
                Gender: oData.Gender || "",
                DateOfBirth: sDateOfBirth ?
                    sDateOfBirth.split("-").reverse().join("/") :
                    "",
                STDCode: sSTDCode,
                MobileNo: sMobileNo,
                Address: sAddress,
                DocumentType: sDocType,
                DocumentName: sDocName,
                Document: sDocContent,
                File: sDocContent,
                FileType: sDocFileType,
                DocumentFile: null
            };

            this.getView().setModel(
                new sap.ui.model.json.JSONModel(oMemberData),
                "Member"
            );

            this._getMemberDialogControl("idDocumentType").setSelectedKey(sDocType).setValueState("None");
            this._getMemberDialogControl("MM_id_FileUploader").setValue(sDocName).setValueState("None");
            this._getMemberDialogControl("MemberDOB").setValue(sDateOfBirth.split('-').reverse().join('/') || "").setValueState("None");

            this._getMemberDialogControl("MemberGenderCombo").setValue(oData.Gender || "").setValueState("None");

            this._getMemberDialogControl("MemberRelationCombo").setValue(oData.Relation || "").setValueState("None");
            this._getMemberDialogControl("MM_id_MemberName").setValue(oData.Name || "").setValueState("None");
            this._getMemberDialogControl("idSelect").setValue(oData.Salutation || "").setValueState("None");
            this._getMemberDialogControl("MemberSTDCode").setValue(sSTDCode).setValueState("None");
            this._getMemberDialogControl("MemberMobileNo")
                .setMaxLength(sSTDCode === "+91" ? 10 : 18)
                .setValue(sMobileNo).setValueState("None");
            this._getMemberDialogControl("MemberAddress").setValue(sAddress).setValueState("None");
            this.UD_Dialog.open();
        },

        onCloseDialog: function () {
            this.UD_Dialog.close();
        },

        onNewMemberDocumentTypeChange: function (oEvent) {
            const oComboBox = oEvent.getSource();
            const sValue = String(oComboBox.getValue() || "").trim();

            // Drop any previous "file missing" error on the uploader,
            // savepress re-evaluates it.
            const oFileUploader = this._getMemberDialogControl("MM_id_FileUploader");

            if (oFileUploader) {
                oFileUploader.setValueState("None");
            }

            if (!sValue) {
                oComboBox.setSelectedKey("");
                oComboBox.setValue("");
                oComboBox.setValueState("None");
                return true;
            }

            const bValid = utils._LCstrictValidationComboBox(oComboBox, "ID");

            if (bValid) {
                // Get the selected key directly from the control rather than
                // waiting for binding to update the model. This handles the
                // case where selectionChange fires before the two-way binding.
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
         * @param {string} sDocType - The document type to use for the new name.
         *                            If not provided, reads from the model.
         */
        _syncMemberDocumentName: function (sDocType) {

            const oModel = this.getView().getModel("Member");

            if (!oModel) {
                return;
            }

            const sCurrentName = String(oModel.getProperty("/DocumentName") || "").trim();

            // Use the provided document type, or fall back to the model property
            const sNewDocType = sDocType || String(oModel.getProperty("/DocumentType") || "").trim();

            if (!sCurrentName || !sNewDocType || sCurrentName === "Compressing...") {
                return;
            }

            const sExt = sCurrentName.includes(".") ?
                sCurrentName.split(".").pop().toLowerCase() :
                "";

            let sNewName = sNewDocType
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "_");

            if (sExt) {
                sNewName += "." + sExt;
            }

            if (sNewName === sCurrentName) {
                return;
            }

            oModel.setProperty("/DocumentName", sNewName);
            oModel.refresh(true);
        },

        _addBusyProcessingRow: function () {
            const oModel = this.getView().getModel("Member");
            const sTempId = "__processing__" + Date.now();
            oModel.setProperty("/DocumentName", "Compressing...");
            oModel.setProperty("/FileType", "");
            oModel.setProperty("/Document", "");
            oModel.setProperty("/File", "");
            oModel.setProperty("/ProcessingActive", true);
            oModel.setProperty("/tempId", sTempId);
            oModel.refresh(true);
            return sTempId;
        },

        _removeProcessingRow: function (sTempId) {
            const oModel = this.getView().getModel("Member");
            const sCurrentTempId = oModel.getProperty("/tempId");
            if (sCurrentTempId === sTempId) {
                oModel.setProperty("/DocumentName", "");
                oModel.setProperty("/FileType", "");
                oModel.setProperty("/Document", "");
                oModel.setProperty("/File", "");
                oModel.setProperty("/tempId", "");
            }
        },

        /**
         * Restores the member dialog's document fields after a failed upload
         * (rejected size / failed compression). The busy processing row wipes
         * them, so without a restore an edit-mode save would silently persist
         * an empty document over the member's existing one.
         */
        _restoreMemberDocumentData: function (oPreviousDocData, sTempId) {
            const oModel = this.getView().getModel("Member");
            if (!oModel || !oPreviousDocData) {
                return;
            }

            // A newer upload may have started meanwhile; do not clobber it.
            if (sTempId && oModel.getProperty("/tempId") !== sTempId) {
                return;
            }

            oModel.setProperty("/DocumentName", oPreviousDocData.DocumentName || "");
            oModel.setProperty("/FileType", oPreviousDocData.FileType || "");
            oModel.setProperty("/Document", oPreviousDocData.Document || "");
            oModel.setProperty("/File", oPreviousDocData.File || "");
            oModel.setProperty("/ProcessingActive", false);
            oModel.setProperty("/tempId", "");
            oModel.refresh(true);
        },

        _showBusyOnUploader: function (bBusy) {
            const oUploader = this._getMemberDialogControl("MM_id_FileUploader");
            if (oUploader && oUploader.setBusy) {
                oUploader.setBusy(bBusy);
            }
        },

        onFacilityFileChange: async function (oEvent) {

            const oFileUploader = oEvent.getSource();
            const oModel = this.getView().getModel("Member");

            const oFile = oEvent.getParameter("files") &&
                oEvent.getParameter("files")[0];

            if (!oFile) {
                return;
            }

            const sDocType = oModel.getProperty("/DocumentType");

            if (!sDocType) {
                sap.m.MessageToast.show(
                    this.i18nModel.getText("pleaseSelectDocumentTypeFirst")
                );

                oFileUploader.clear();
                return;
            }

            const sFileName = oFile.name || "";

            const sExt = sFileName.includes(".") ?
                sFileName.split(".").pop().toLowerCase() :
                "";

            const bAllowedExt = [
                "jpg",
                "jpeg",
                "png",
                "webp",
                "pdf"
            ].includes(sExt);

            if (!bAllowedExt) {

                sap.m.MessageToast.show(
                    this.i18nModel.getText("OnlyPDFJPGJPEGPNGWEBPallowed")
                );

                oFileUploader.clear();
                return;
            }

            let processedFile = oFile;
            const MAX_SIZE_KB = 400;
            const iMaxSizeBytes = MAX_SIZE_KB * 1024;
            const isImage = ["jpg", "jpeg", "png", "webp"].includes(sExt);

            // Non-compressible files (e.g. PDF) over the limit are rejected
            // BEFORE any state is touched. Setting _selectedFile or wiping the
            // model's document fields first would let savepress pass the
            // document validation and save an edit with an empty document.
            if (oFile.size > iMaxSizeBytes && !isImage) {
                sap.m.MessageToast.show(this.i18nModel.getText("Pleaseuploadafileunder400KB"));
                this._selectedFile = null;
                oFileUploader.clear();
                return;
            }

            // Snapshot the current document data: the busy processing row
            // overwrites it, and every failed upload path must restore it.
            const oPreviousDocData = {
                DocumentName: String(oModel.getProperty("/DocumentName") || ""),
                FileType: oModel.getProperty("/FileType") || "",
                Document: oModel.getProperty("/Document") || "",
                File: oModel.getProperty("/File") || ""
            };

            this._selectedFile = oFile;

            const sTempId = this._addBusyProcessingRow();
            this._showBusyOnUploader(true);

            try {
                if (oFile.size > iMaxSizeBytes && isImage) {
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
                    processedFile = await imageCompression(oFile, options);
                    this.closeBusyDialog();

                    if (processedFile.size > iMaxSizeBytes) {
                        sap.m.MessageToast.show(this.i18nModel.getText("fileCompressionFailed", [oFile.name]));
                        this._selectedFile = null;
                        this._restoreMemberDocumentData(oPreviousDocData, sTempId);
                        return;
                    }
                }

                const base64 = await new Promise(function (resolve, reject) {
                    const reader = new FileReader();
                    reader.onload = function () { resolve(reader.result.split(",")[1]); };
                    reader.onerror = reject;
                    reader.readAsDataURL(processedFile);
                });

                let sNewName = sDocType
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, "_");

                sNewName += "." + sExt;

                this._removeProcessingRow(sTempId);

                oModel.setProperty("/DocumentName", sNewName);
                oModel.setProperty("/DocumentFile", processedFile);
                oModel.setProperty("/Document", base64);
                oModel.setProperty("/File", base64);
                oModel.setProperty("/FileType", processedFile.type || "");
                oModel.refresh(true);

                oFileUploader.setValueState("None");

            } catch (err) {
                this.closeBusyDialog();
                this._selectedFile = null;
                this._restoreMemberDocumentData(oPreviousDocData, sTempId);
                console.error(err);
                sap.m.MessageBox.error(err.message || this.getView().getModel("i18n").getResourceBundle().getText("compressionFailedTry"));
            } finally {
                oFileUploader.clear();
                this._showBusyOnUploader(false);
                oModel.setProperty("/ProcessingActive", false);
            }
        },

        onMemberFileSizeExceed: function (oEvent) {

            const sFileName = oEvent.getParameter("fileName") || "File";

            sap.m.MessageToast.show(
               this.i18nModel.getText("fileExceeds400KB", [sFileName])
            );

            oEvent.getSource().clear();
        },

        onPreviewMemberDocument: function () {
            const oDoc = this.getView().getModel("Member").getData();
            this._previewDocument(oDoc);
        },

        // _previewDocument: function(oDoc) {
        //     const sRawSource = String(oDoc?.File || oDoc?.Document || oDoc?.Attachment || "").trim();

        //     if (!sRawSource) {
        //         MessageToast.show("No document to preview.");
        //         return;
        //     }

        //     const aDataUrlParts = /^data:([^;]+);base64,(.+)$/i.exec(sRawSource);
        //     const sRawBase64 = aDataUrlParts ? aDataUrlParts[2] : sRawSource;
        //     const normalizeBase64 = function(sValue) {
        //         let sNormalized = String(sValue || "").replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/");
        //         const iRemainder = sNormalized.length % 4;

        //         if (iRemainder) {
        //             sNormalized += "=".repeat(4 - iRemainder);
        //         }

        //         return sNormalized;
        //     };

        //     const autoDecodeBase64 = function(sValue) {
        //         if (!sValue) {
        //             return "";
        //         }

        //         let sDecoded = String(sValue).replace(/\s/g, "");
        //         // If already starts with known signatures, assume it's single-encoded
        //         if (sDecoded.startsWith("iVB") || sDecoded.startsWith("/9j") || sDecoded.startsWith("JVBER")) {
        //             return sDecoded;
        //         }
        //         // Otherwise try decode once
        //         try {
        //             return atob(sDecoded);
        //         } catch (e) {
        //             // If decode fails, return original (might be already decoded)
        //             return sDecoded;
        //         }
        //     };

        //     const sBase64 = normalizeBase64(autoDecodeBase64(sRawBase64));
        //     let sMimeType = String(oDoc.FileType || oDoc.MimeType || "").toLowerCase().trim();

        //     if (!sMimeType && aDataUrlParts) {
        //         sMimeType = String(aDataUrlParts[1] || "").toLowerCase();
        //     }

        //     if (sMimeType === "pdf" || sMimeType === ".pdf") {
        //         sMimeType = "application/pdf";
        //     } else if (sMimeType === "jpg" || sMimeType === "jpeg" || sMimeType === ".jpg" || sMimeType === ".jpeg") {
        //         sMimeType = "image/jpeg";
        //     } else if (sMimeType === "png" || sMimeType === ".png") {
        //         sMimeType = "image/png";
        //     } else if (sMimeType === "webp" || sMimeType === ".webp") {
        //         sMimeType = "image/webp";
        //     }

        //     if (!sMimeType) {
        //         if (sBase64.startsWith("iVB")) {
        //             sMimeType = "image/png";
        //         } else if (sBase64.startsWith("/9j")) {
        //             sMimeType = "image/jpeg";
        //         } else if (sBase64.startsWith("UklGR")) {
        //             sMimeType = "image/webp";
        //         } else if (sBase64.startsWith("JVBER")) {
        //             sMimeType = "application/pdf";
        //         }
        //     }
        //     //     fileType: oDoc?.FileType || oDoc?.MimeType || "",
        //     //     detectedMimeType: sMimeType,
        //     //     rawSourcePrefix: sRawSource.slice(0, 120),
        //     //     rawSourceLength: sRawSource.length,
        //     //     hasDataUrlPrefix: !!aDataUrlParts,
        //     //     normalizedBase64Prefix: sBase64.slice(0, 120),
        //     //     normalizedBase64Length: sBase64.length
        //     // });

        //     if (sMimeType.indexOf("image/") === 0) {
        //         const sImageSrc = `data:${sMimeType};base64,${sBase64}`;
        //         const oImage = new sap.m.Image({
        //             densityAware: false,
        //             width: "100%",
        //             height: "100%"
        //         });

        //         const oDialog = new sap.m.Dialog({
        //             title: oDoc.FileName || oDoc.DocumentName || "Document Preview",
        //             contentWidth: "50%",
        //             contentHeight: "60%",
        //             draggable: true,
        //             resizable: true,
        //             horizontalScrolling: false,
        //             verticalScrolling: false,
        //             contentPadding: "0rem",
        //             content: [new sap.m.FlexBox({
        //                 width: "100%",
        //                 height: "100%",
        //                 justifyContent: "Center",
        //                 alignItems: "Center",
        //                 items: [oImage]
        //             })],
        //             beginButton: new sap.m.Button({
        //                 text: "Close",
        //                 press: function() {
        //                     oDialog.close();
        //                 }
        //             }).addStyleClass("myUnifiedBtn"),
        //             afterClose: function() {
        //                 oDialog.destroy();
        //             }
        //         });

        //         this.getView().addDependent(oDialog);
        //         oImage.setSrc(sImageSrc);
        //         oDialog.open();
        //         return;
        //     }

        //     if (sMimeType === "application/pdf") {
        //         let sByteChars = "";

        //         try {
        //             sByteChars = atob(sBase64);
        //         } catch (oError) {
        //             console.error("[Booking] PDF preview decode failed", {
        //                 error: oError?.message || oError,
        //                 fileName: oDoc?.FileName || oDoc?.DocumentName || "",
        //                 fileType: oDoc?.FileType || oDoc?.MimeType || "",
        //                 rawSourcePrefix: sRawSource.slice(0, 200),
        //                 rawSourceLength: sRawSource.length,
        //                 normalizedBase64Prefix: sBase64.slice(0, 200),
        //                 normalizedBase64Length: sBase64.length
        //             });
        //             MessageToast.show("PDF content is not valid base64. Check console.");
        //             return;
        //         }

        //         const aByteArrays = [];

        //         for (let iOffset = 0; iOffset < sByteChars.length; iOffset += 512) {
        //             const sSlice = sByteChars.slice(iOffset, iOffset + 512);
        //             const aByteNumbers = new Array(sSlice.length);

        //             for (let i = 0; i < sSlice.length; i++) {
        //                 aByteNumbers[i] = sSlice.charCodeAt(i);
        //             }

        //             aByteArrays.push(new Uint8Array(aByteNumbers));
        //         }

        //         const oBlob = new Blob(aByteArrays, {
        //             type: "application/pdf"
        //         });

        //         if (this._customerPreviewUrl) {
        //             URL.revokeObjectURL(this._customerPreviewUrl);
        //         }

        //         this._customerPreviewUrl = URL.createObjectURL(oBlob);

        //         const oPdfDialog = new sap.m.Dialog({
        //             title: oDoc.FileName || oDoc.DocumentName || "Document Preview",
        //             stretch: true,
        //             draggable: true,
        //             resizable: true,
        //             contentWidth: "60%",
        //             contentHeight: "60%",
        //             horizontalScrolling: false,
        //             verticalScrolling: false,
        //             contentPadding: "0rem",
        //             content: [new sap.ui.core.HTML({
        //                 sanitizeContent: false,
        //                 content: `
        //                     <div style="width:100%;height:100%;overflow:hidden;">
        //                         <iframe src="${this._customerPreviewUrl}" style="width:100%;height:calc(100vh - 100px);border:none;display:block;"></iframe>
        //                     </div>
        //                 `
        //             })],
        //             beginButton: new sap.m.Button({
        //                 text: "Close",
        //                 press: function() {
        //                     oPdfDialog.close();
        //                 }
        //             }).addStyleClass("myUnifiedBtn"),
        //             afterClose: function() {
        //                 if (this._customerPreviewUrl) {
        //                     URL.revokeObjectURL(this._customerPreviewUrl);
        //                     this._customerPreviewUrl = null;
        //                 }

        //                 oPdfDialog.destroy();
        //             }.bind(this)
        //         });

        //         this.getView().addDependent(oPdfDialog);
        //         oPdfDialog.open();
        //         return;
        //     }

        //     MessageToast.show("Unsupported document format.");
        // },
        _previewDocument: async function (oDoc) {
            const sRawSource = String(
                oDoc?.File ||
                oDoc?.Document ||
                oDoc?.Attachment ||
                ""
            ).trim();

            if (!sRawSource) {
                sap.m.MessageToast.show(this.i18nModel.getText("Nodocumenttopreview"));
                return;
            }

            const aDataUrlParts = /^data:([^;]+);base64,(.+)$/i.exec(sRawSource);
            const sRawBase64 = aDataUrlParts ? aDataUrlParts[2] : sRawSource;

            function normalizeBase64(sValue) {
                let sNormalized = String(sValue || "")
                    .replace(/\s/g, "")
                    .replace(/-/g, "+")
                    .replace(/_/g, "/");

                const iRemainder = sNormalized.length % 4;

                if (iRemainder) {
                    sNormalized += "=".repeat(4 - iRemainder);
                }

                return sNormalized;
            }

            function autoDecodeBase64(sValue) {
                if (!sValue) {
                    return "";
                }

                let sDecoded = String(sValue).replace(/\s/g, "");

                for (let i = 0; i < 5; i++) {
                    try {
                        if (
                            sDecoded.startsWith("iVB") ||      // PNG
                            sDecoded.startsWith("/9j") ||      // JPG / JPEG
                            sDecoded.startsWith("JVBER") ||    // PDF
                            sDecoded.startsWith("UklGR")       // WEBP
                        ) {
                            return sDecoded;
                        }

                        sDecoded = atob(sDecoded);
                    } catch (e) {
                        break;
                    }
                }

                return sDecoded;
            }

            const sBase64 = normalizeBase64(autoDecodeBase64(sRawBase64));

            let sMimeType = String(
                oDoc?.FileType ||
                oDoc?.MimeType ||
                ""
            ).toLowerCase().trim();

            if (!sMimeType && aDataUrlParts) {
                sMimeType = String(aDataUrlParts[1] || "").toLowerCase();
            }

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

            if (!sMimeType) {
                if (sBase64.startsWith("iVB")) {
                    sMimeType = "image/png";
                } else if (sBase64.startsWith("/9j")) {
                    sMimeType = "image/jpeg";
                } else if (sBase64.startsWith("UklGR")) {
                    sMimeType = "image/webp";
                } else if (sBase64.startsWith("JVBER")) {
                    sMimeType = "application/pdf";
                } else {
                    sMimeType = "application/octet-stream";
                }
            }

            const sFileName =
                oDoc?.FileName ||
                oDoc?.DocumentName ||
                "Document Preview";

            this._sPreviewFileName = sFileName;
            this._sPreviewMimeType = sMimeType;
            this._sPreviewBase64 = sBase64;

            // Destroy old preview dialog
            if (this._oPreviewDialog) {
                this._oPreviewDialog.destroy();
                this._oPreviewDialog = null;
            }

            // Load common preview fragment
            this._oPreviewDialog = await sap.ui.core.Fragment.load({
                id: this.getView().getId(),
                name: "sap.ui.com.project1.fragment.DocumentPreview",
                controller: this
            });

            this.getView().addDependent(this._oPreviewDialog);

            const oDialog = sap.ui.core.Fragment.byId(
                this.getView().getId(),
                "previewDialog"
            );

            const oImage = sap.ui.core.Fragment.byId(
                this.getView().getId(),
                "previewImage"
            );

            const oHtml = sap.ui.core.Fragment.byId(
                this.getView().getId(),
                "previewHtml"
            );

            oDialog.setTitle(sFileName);

            oImage.setVisible(false);
            oImage.setSrc("");

            oHtml.setVisible(false);
            oHtml.setContent("");

            // Cleanup previous PDF URL
            if (this._pdfBlobUrl) {
                URL.revokeObjectURL(this._pdfBlobUrl);
                this._pdfBlobUrl = null;
            }

            // ================= IMAGE PREVIEW =================
            if (sMimeType.indexOf("image/") === 0) {
                const sImageSrc = `data:${sMimeType};base64,${sBase64}`;
                const oNativeImg = new Image();

                oNativeImg.onload = function () {
                    const viewportW = window.innerWidth * 0.8;
                    const viewportH = window.innerHeight * 0.8;
                    const imgRatio = oNativeImg.width / oNativeImg.height;

                    let finalWidth = viewportW;
                    let finalHeight = viewportW / imgRatio;

                    if (finalHeight > viewportH) {
                        finalHeight = viewportH;
                        finalWidth = viewportH * imgRatio;
                    }

                    oDialog.setContentWidth(finalWidth + "px");
                    oDialog.setContentHeight(finalHeight + "px");

                    oImage.setSrc(sImageSrc);
                    oImage.setVisible(true);

                    oDialog.open();
                }.bind(this);

                oNativeImg.onerror = function () {
                    sap.m.MessageToast.show(this.i18nModel.getText("previewimage"));
                };

                oNativeImg.src = sImageSrc;

                return;
            }

            // ================= PDF PREVIEW =================
            if (sMimeType === "application/pdf") {
                let sByteChars = "";

                try {
                    sByteChars = atob(sBase64);
                } catch (oError) {
                    console.error("[Preview] PDF decode failed", {
                        error: oError?.message || oError,
                        fileName: sFileName,
                        fileType: sMimeType,
                        rawSourcePrefix: sRawSource.slice(0, 200),
                        rawSourceLength: sRawSource.length,
                        normalizedBase64Prefix: sBase64.slice(0, 200),
                        normalizedBase64Length: sBase64.length
                    });

                    sap.m.MessageToast.show(this.i18nModel.getText("pleaseSelectDocumentTypeFirst"));
                    return;
                }

                const aByteArrays = [];

                for (let iOffset = 0; iOffset < sByteChars.length; iOffset += 512) {
                    const sSlice = sByteChars.slice(iOffset, iOffset + 512);
                    const aByteNumbers = new Array(sSlice.length);

                    for (let i = 0; i < sSlice.length; i++) {
                        aByteNumbers[i] = sSlice.charCodeAt(i);
                    }

                    aByteArrays.push(new Uint8Array(aByteNumbers));
                }

                const oBlob = new Blob(aByteArrays, {
                    type: "application/pdf"
                });

                this._pdfBlobUrl = URL.createObjectURL(oBlob);

                // Mobile: directly download PDF instead of iframe preview
                if (sap.ui.Device.system.phone) {
                    const oLink = document.createElement("a");

                    oLink.href = this._pdfBlobUrl;
                    oLink.download = sFileName;
                    document.body.appendChild(oLink);
                    oLink.click();
                    document.body.removeChild(oLink);

                    sap.m.MessageToast.show(this.i18nModel.getText("fileDownloaded"));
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
                    src="${this._pdfBlobUrl}#toolbar=0&navpanes=0&scrollbar=0"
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
                oHtml.setVisible(true);

                oDialog.open();
                return;
            }

            // Unsupported preview, but still allow download fallback
            this.onDownloadPreview();
            sap.m.MessageToast.show(this.i18nModel.getText("UnsupporteddocumentformatDownloadstartedifsupported"));
        },
        onDeleteMemberDocument: function () {

            const oModel = this.getView().getModel("Member");

            oModel.setProperty("/DocumentName", "");
            oModel.setProperty("/DocumentFile", null);
            oModel.setProperty("/Document", "");
            oModel.setProperty("/File", "");
            oModel.setProperty("/FileType", "");
            oModel.setProperty("/DocumentType", "");

            oModel.refresh(true);

            const oFileUploader = this._getMemberDialogControl("MM_id_FileUploader");

            if (oFileUploader) {
                oFileUploader.clear();
                oFileUploader.setValueState("None");
            }

            this._selectedFile = null;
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

            const oFileUploader = this._getMemberDialogControl("MM_id_FileUploader");

            const sDocumentType = String(oMember.DocumentType || "").trim();

            // A file is considered present if it was just uploaded
            // (Document/File/DocumentName filled by onFacilityFileChange)
            // or if it is the document already stored on the member.
            const bHasFile = !!(
                oMember.File ||
                oMember.Document ||
                oMember.DocumentName ||
                this._selectedFile
            );

            // File Type selected but nothing uploaded -> block
            if (sDocumentType && !bHasFile) {

                // if (oFileUploader) {
                //         // oFileUploader.setValueState("Error");
                //         // oFileUploader.setValueStateText(
                //         //     "Please upload a file for the selected document type"
                //         // );
                // }

                sap.m.MessageToast.show(
                 this.i18nModel.getText("pleaseUploadFileForDocumentType", [sDocumentType])
                );

                return false;
            }

            // File uploaded but no File Type selected -> block
            if (!sDocumentType && bHasFile) {

                sap.m.MessageToast.show(
                    this.i18nModel.getText("selectDocType")
                );

                return false;
            }

            if (oFileUploader) {
                oFileUploader.setValueState("None");
            }

            return true;
        },
onLanguagePress: function (oEvent) {
    if (!this._oLanguagePopover) {
        this._oLanguagePopover = new sap.m.Popover({
            title: this.getView().getModel("i18n").getResourceBundle().getText("Choose Language"),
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
        this.getView().byId("id_languageBtn").setText(sLanguage);
               var oResourceModel = new sap.ui.model.resource.ResourceModel({
         bundleName: "sap.ui.com.project1.i18n.i18n",
         bundleLocale: sLocale
     });

     // Set new model on view
     this.getView().setModel(oResourceModel, "i18n");

     // Refresh bindings
     this.getView().getModel("i18n").refresh(true);

     // Re-capture the bundle so this.i18nModel.getText(...) calls
     // (used everywhere outside XML bindings) use the new locale too.
     this.i18nModel = oResourceModel.getResourceBundle();
     }

         

    if (this._oLanguagePopover) {
        this._oLanguagePopover.close();
    }
},
        savepress: function () {

            var oMember = this.getView().getModel("Member").getData();

            if (utils._LCstrictValidationComboBox(this._getMemberDialogControl("idSelect"), "ID") &&
                utils._LCvalidateName(this._getMemberDialogControl("MM_id_MemberName"), "ID") &&
                utils._LCvalidateDate(this._getMemberDialogControl("MemberDOB"), "ID") &&
                utils._LCstrictValidationComboBox(this._getMemberDialogControl("MemberGenderCombo"), "ID") &&
                (oMember.Relation === "Self" || utils._LCstrictValidationComboBox(this._getMemberDialogControl("MemberRelationCombo"), "ID")) &&
                this._validateMemberContactFields() &&
                utils._LCstrictValidationComboBox(this._getMemberDialogControl("idDocumentType"), "ID")
            ) {

                if (!oMember.DocumentType) {
                    sap.m.MessageToast.show(
                         this.i18nModel.getText("selectDocType")
                    );
                    return;
                }

                // File Type selected -> a file must actually be uploaded.
                // Applies to both CREATE and UPDATE.
                if (!this._validateMemberDocument(oMember)) {
                    return;
                }

                if (
                    this._mode === "CREATE" &&
                    !oMember.Document
                ) {
                    sap.m.MessageToast.show(
                         this.i18nModel.getText("Pleaseuploadadocument")
                    );
                    return;
                }

                // UserID is mandatory in the payload. In UPDATE mode the table
                // row may not carry it, so fall back to the logged-in profile.
                const sUserID = oMember.UserID ||
                    (this._existingFileData && this._existingFileData.UserID) ||
                    this.getView().getModel("profileData").getProperty("/UserID") ||
                    "";

                const sSTDCode = String(this._getMemberDialogControl("MemberSTDCode").getValue() || "").trim();
                const sMobileNo = String(this._getMemberDialogControl("MemberMobileNo").getValue() || "").replace(/\D/g, "");
                const sAddress = String(this._getMemberDialogControl("MemberAddress").getValue() || "").trim();

                return this._uploadDocument({
                    MemberID: oMember.MemberID, UserID: sUserID, Salutation: oMember.Salutation,
                    Name: oMember.Name, Relation: oMember.Relation, Gender: oMember.Gender,
                    DateOfBirth: oMember.DateOfBirth ? oMember.DateOfBirth.split("/").reverse().join("-") : "",
                    STDCode: sSTDCode, MobileNo: sMobileNo, Address: sAddress
                }, oMember);

            } else {

                sap.m.MessageToast.show(
                    this.i18nModel.getText("fillMandatoryFields")
                );
            }
        },

        _uploadDocument: async function (oMemberData, oDraft) {
            if (this._bSavingMember) return;
            this._bSavingMember = true;
            this.getBusyDialog();
            try {
                await this._saveMemberWithIdentityDocument(oMemberData, oDraft, this._mode === "CREATE", this._existingFileData?.DocumentType);
                this.UD_Dialog.close();
                this._selectedFile = null;
                this._existingFileData = null;
                sap.m.MessageToast.show(this.i18nModel.getText("docUploadSuccess"));
                await this.onTableSelect();
            } catch (oError) {
                sap.m.MessageToast.show(oError.message || this.i18nModel.getText("errorUploadingDocuments"));
            } finally {
                this._bSavingMember = false;
                this.closeBusyDialog();
            }
        },

        _generateMemberID: function (oBookingView) {
            const sUserID = this.getView().getModel("profileData").getData().UserID || ""
            const aMasterMembers = this.getView().getModel("profileData").getData().Members || [];

            // Filter members that match the UserID pattern (e.g., "00013_XX")
            const aUserMembers = aMasterMembers.filter(function (oMember) {
                if (!oMember.MemberID) return false;
                return String(oMember.MemberID).startsWith(sUserID + "_");
            });

            let iMaxSuffix = 0;

            if (aUserMembers.length > 0) {
                // Extract suffixes and find the maximum
                aUserMembers.forEach(function (oMember) {
                    const sMemberID = String(oMember.MemberID || "");
                    const aParts = sMemberID.split("_");
                    if (aParts.length === 2) {
                        const iSuffix = parseInt(aParts[1], 10);
                        if (!isNaN(iSuffix) && iSuffix > iMaxSuffix) {
                            iMaxSuffix = iSuffix;
                        }
                    }
                });
            }

            // Increment by 1
            const iNewSuffix = iMaxSuffix + 1;

            // Format with leading zeros (2 digits)
            const sFormattedSuffix = iNewSuffix < 10 ? "0" + iNewSuffix : String(iNewSuffix);

            const sNewMemberID = sUserID + "_" + sFormattedSuffix;

            return sNewMemberID;
        },

        onNewMemberSalutationChange: function (oEvent) {
            const oSalutation = oEvent.getSource();
            const sKey = oSalutation.getSelectedKey();
            const oGender = this._getMemberDialogControl("MemberGenderCombo");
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

        /**
         * Validates the contact fields of the member dialog when saving.
         * STD code / mobile are optional, but a value must match the same
         * rules used by the admin signup form. Address is mandatory.
         */
        _validateMemberContactFields: function () {
            const oSTD = this._getMemberDialogControl("MemberSTDCode");
            const oMobile = this._getMemberDialogControl("MemberMobileNo");
            const oAddress = this._getMemberDialogControl("MemberAddress");
            const sSTD = String((oSTD && oSTD.getValue()) || "").trim();
            const sMobile = String((oMobile && oMobile.getValue()) || "").replace(/\D/g, "");
            const sRelation = this.getView().getModel("Member")?.getProperty("/Relation");
            let bValid = true;

            // Self fields are pre-filled from HM_Login and disabled, so there
            // is nothing the user can correct here.
            if (this._isSelfMember(sRelation)) {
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
                oMobile.setValue(sMobile);
                // STD code and mobile number form a pair: both filled or both empty.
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
                const sAddress = String(oAddress.getValue() || "").trim();
                if (!sAddress) {
                    oAddress.setValueState("Error");
                    oAddress.setValueStateText(this.i18nModel.getText("vrErrAddress"));
                    bValid = false;
                } else {
                    oAddress.setValueState("None");
                }
            }

            return bValid;
        },

        onMemberSTDChange: function (oEvent) {
            const oSTD = oEvent.getSource();
            const oMobile = this._getMemberDialogControl("MemberMobileNo");
            const sValue = String(oSTD.getValue() || "").trim().slice(0, 10);
            const bValidSTD = !sValue || /^\+[1-9][0-9]{0,8}$/.test(sValue);
            oSTD.setValue(sValue);
            this.getView().getModel("Member").setProperty("/STDCode", sValue);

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
                oMobile.setMaxLength(bIndia ? 10 : 18);
                // Re-check an already entered number against the new STD code.
                const sMobile = String(oMobile.getValue() || "").replace(/\D/g, "");
                if (sMobile) {
                    oMobile.setValue(sMobile);
                    if (!sValue) {
                        oMobile.setValueState("Error");
                        oMobile.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                    } else if (!bValidSTD) {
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
            const sSTD = String((this.getView().getModel("Member").getProperty("/STDCode")) || "").trim();
            const sValue = String(oInput.getValue() || "").replace(/\D/g, "");
            oInput.setValue(sValue);

            if (!sValue) {
                oInput.setValueState("None");
                // Clearing the mobile also resolves the "select STD first" error
                // when the STD field is empty (both empty is a valid pair).
                const oSTDControl = this._getMemberDialogControl("MemberSTDCode");
                if (oSTDControl && !String(oSTDControl.getValue() || "").trim()) {
                    oSTDControl.setValueState("None");
                }
                return;
            }
            if (!/^\+[1-9][0-9]{0,8}$/.test(sSTD)) {
                const oSTD = this._getMemberDialogControl("MemberSTDCode");
                if (oSTD) {
                    oSTD.setValueState("Error");
                    oSTD.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                }
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                return;
            }
            const oSTD = this._getMemberDialogControl("MemberSTDCode");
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
            this.getView().getModel("Member").setProperty("/Address", oInput.getValue() || "");
            oInput.setValueState("None");
        },

        onEditSaveProfile: async function () {
            const oModel = this.getView().getModel("profileData");
            var data = oModel.getData()
            const isEditMode = oModel.getProperty("/isEditMode");
            if (!isEditMode) {
                oModel.setProperty("/isEditMode", true);
                oModel.setProperty("/Country", data.Country);
                // Snapshot the login identity fields so the save path can detect
                // whether they must also be synced to the Self member record
                // (HM_MemberDocument) in addition to the HM_Login update.
                this._oIdentitySnapshot = {
                    Salutation: oModel.getProperty("/Salutation") || "",
                    Name: oModel.getProperty("/name") || "",
                    DateOfBirth: oModel.getData().dob || "",
                    Gender: oModel.getProperty("/gender") || ""
                };
                if (data.Salutation === "Dr.") {
                    this.getView().byId("id_gender1").setEnabled(true)
                } else {
                    this.getView().byId("id_gender1").setEnabled(false)
                }
                return;
            }
            const isMandatoryValid = (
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

            if (!isMandatoryValid) {
                MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                return;
            }

            // Final sync: a manually typed city must reach the model even when the
            // change event did not fire before Save was pressed.
            const oCityCB = this.byId("id_city1");
            const oSelectedCityItem = oCityCB.getSelectedItem();
            if (oSelectedCityItem) {
                oModel.setProperty("/City", oSelectedCityItem.getKey() || oSelectedCityItem.getText());
            } else {
                oModel.setProperty("/City", (oCityCB.getValue() || "").trim());
            }
            const payload = {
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
                await this.ajaxUpdateWithJQuery("HM_Login", payload);
                Object.assign(this._oLoggedInUser, payload.data);
                const oLoginmodel = this.getView().getModel("LoginModel");
                oLoginmodel.setProperty("/EmployeeName", payload.data.UserName);
                oLoginmodel.setProperty("/UserName", payload.data.UserName);
                oLoginmodel.setProperty("/Salutation", payload.data.Salutation);
                oLoginmodel.setProperty("/MobileNo", payload.data.MobileNo);
                oLoginmodel.setProperty("/Address", payload.data.Address);
                oLoginmodel.setProperty("/STDCode", payload.data.STDCode);
                oLoginmodel.refresh(true);

                // Identity fields changed -> mirror them onto the Self member
                // record. HM_Login already succeeded, so a sync failure must not
                // roll back or fail the profile update itself.
                var bMemberSyncFailed = false;
                if (this._hasIdentityFieldsChanged(oModel)) {
                    try {
                        await this._syncSelfMemberIdentity();

                        // Refresh the member list only when the Members tab is
                        // currently visible: switching to that tab later already
                        // triggers its own HM_Memberonly read, so refreshing on
                        // other tabs would be a redundant call.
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

        /**
         * Compares the current Salutation / Name / DateOfBirth / Gender values
         * against the snapshot captured when edit mode was entered.
         */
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

        /**
         * PUTs the changed login identity fields (Salutation, Name,
         * DateOfBirth, Gender) to the Self member record in HM_MemberDocument.
         * Only these fields plus the MemberID/UserID identifiers are sent:
         * Relation and documents are deliberately omitted so the backend keeps
         * the stored values untouched. HM_Login stores the name as "UserName",
         * while HM_MemberDocument stores it as "Name".
         */
        _syncSelfMemberIdentity: async function () {
            const oModel = this.getView().getModel("profileData");
            const sUserID = oModel.getProperty("/UserID") || "";

            if (!sUserID) {
                return;
            }

            var sSalutation = oModel.getProperty("/Salutation") || "";
            var sName = oModel.getProperty("/name") || "";
            var sDob = oModel.getData().dob || "";
            var sGender = oModel.getProperty("/gender") || "";

            // Resolve the Self member: prefer the already-loaded Members list and
            // fall back to HM_Memberonly when the Members tab was never opened.
            var oSelfMember = (oModel.getProperty("/Members") || []).find(function (oMember) {
                return String(oMember.Relation || "").trim().toLowerCase() === "self";
            });

            if (!oSelfMember) {
                try {
                    var resp = await this.ajaxReadWithJQuery("HM_Memberonly", {
                        UserID: sUserID
                    });
                    var aMemberData = Array.isArray(resp?.data) ? resp.data : (resp?.data ? [resp.data] : []);
                    oSelfMember = aMemberData.find(function (oMember) {
                        return String(oMember.Relation || "").trim().toLowerCase() === "self";
                    });
                } catch (oError) {
                    oSelfMember = null;
                }
            }

            var sMemberID = (oSelfMember && oSelfMember.MemberID) || sUserID;

            var oPayload = {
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
            };

            await this.ajaxUpdateWithJQuery("HM_MemberDocument", oPayload);
        },

        onPressBookingRow: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("profileData");
            var oBookingData = oContext.getObject();
            var sBookingID = btoa(oBookingData.BookingID.toString());

            if (!sBookingID) {
                sap.m.MessageToast.show(this.i18nModel.getText("BookingIDnotfoundforthisbooking"));
                return;
            }

            // The edit flow resolves occupants from the booking returned by HM_Customer.
            this.getOwnerComponent().getRouter().navTo("RouteEditBooking", {
                BookingID: encodeURIComponent(sBookingID)
            });
        },

        onPressManageInvoice: function (oEvent) {
            this.getOwnerComponent().getRouter().navTo("RouteManageInvoiceDetails", {
                sPath: encodeURIComponent(oEvent.getSource().getBindingContext("profileData").getObject().InvNo),
                dash: "Customerinvoice"
            });
        },

        calculateTotals: function (aPersons, sStartDate, sEndDate, RoomPrice) {
            const oStartDate = this._parseDate(sStartDate);
            const oEndDate = this._parseDate(sEndDate);

            if (!oStartDate || !oEndDate) {
                MessageToast.show(this.i18nModel.getText("invalidStartEndDate"));
                return null;
            }
            const diffTime = oEndDate - oStartDate;
            const iDays = Math.ceil(diffTime / (1000 * 3600 * 24));
            // if (iDays <= 0) {
            //     MessageToast.show(this.i18nModel.getText("endDatemustbeafterStartDate"));
            //     return null;
            // }

            let totalFacilityPricePerDay = 0;
            let aAllFacilities = [];
            aPersons.forEach((oPerson, iIndex) => {
                const aFacilities = oPerson.Facilities?.SelectedFacilities || [];
                aFacilities.forEach((f) => {
                    // Defensive coding to avoid undefined values
                    const sFacilityName = f.facilitiname || f.facilityname || "N/A";
                    const fPrice = parseFloat(f.facilitiPrice || f.facilitiPrice || 0);
                    const fTotal = (fPrice * iDays).toFixed(2);
                    const aEndDate = f.enddate

                    totalFacilityPricePerDay += fPrice;

                    aAllFacilities.push({
                        PersonName: oPerson.FullName || `Person ${iIndex + 1}`,
                        FacilityName: sFacilityName,
                        Price: fPrice,
                        StartDate: sStartDate,
                        EndDate: aEndDate,
                        TotalDays: iDays,
                        TotalAmount: fTotal,
                        Image: f.Image || f.image || ""
                    });
                });
            });

            const totalFacilityPrice = totalFacilityPricePerDay * iDays;
            const grandTotal = totalFacilityPrice + Number(RoomPrice || 0);

            return {
                TotalDays: iDays,
                TotalFacilityPrice: totalFacilityPrice,
                GrandTotal: grandTotal,
                AllSelectedFacilities: aAllFacilities
            };
        },

        // 🗓️ Helper date parser
        _parseDate: function (sDate) {
            if (!sDate) return null;

            // If it's already a Date object
            if (sDate instanceof Date) {
                return sDate;
            }

            // Convert from DD/MM/YYYY or YYYY-MM-DD
            if (sDate.includes("/")) {
                const [d, m, y] = sDate.split("/");
                return new Date(`${y}-${m}-${d}`);
            } else {
                return new Date(sDate);
            }
        },

        onTableUpdateFinished: function () {
            this._updateRowCount();
        },

        /**
         * Group header for the Raised Support table (grouped by Status), styled
         * the same way as the support management view.
         */
        // getGroupHeader: function (oGroup) {
        //     return this.getStyledGroupHeader(oGroup);
        // },

        _updateRowCount: function () {
            const oProfileModel = this.getView().getModel("profileData");
            const sSelectedTab = oProfileModel.getProperty("/selectedTab");
            let oTable;

            if (sSelectedTab === "Payment") {
                oTable = this.byId("Id_PaymentTable1");
            } else if (sSelectedTab === "Booking History") {
                oTable = this.byId("Id_ProfileaTable1");
            } else if (sSelectedTab === "Complaints") {
                oTable = this.byId("Id_CompmaintTable");
            } else if (sSelectedTab === "Damage") {
                oTable = this.byId("Id_DamageTable");
            } else if (sSelectedTab === "Raised Support") {
                oTable = this.byId("Id_SupportTable");
            } else if (sSelectedTab === "Members") {
                oTable = this.byId("Id_MemberTable");
            }

            if (!oTable) return;

            const oBinding = oTable.getBinding("items");
            const length = oBinding ? oBinding.getLength() : 0;

            if (sSelectedTab === "Payment") {
                oProfileModel.setProperty("/paymentCount", length);
            } else if (sSelectedTab === "Booking History") {
                oProfileModel.setProperty("/bookingCount", length);
            } else if (sSelectedTab === "Complaints") {
                oProfileModel.setProperty("/complainCount", length);
            } else if (sSelectedTab === "Damage") {
                oProfileModel.setProperty("/damageCount", length);
            } else if (sSelectedTab === "Raised Support") {
                oProfileModel.setProperty("/supportCount", length);
            } else if (sSelectedTab === "Members") {
                oProfileModel.setProperty("/memberCount", length);
            }
        },

        onTableSelect: async function (oEvent) {
            const sKey = oEvent ? oEvent.getParameter("key") : "Members";
            const oModel = this.getView().getModel("profileData");
            oModel.setProperty("/selectedTab", sKey);
            this.clearGlobalSearch();

            // When Booking History tab selected, fetch fresh booking data
            if (sKey === "Booking History") {
                await this._loadBookings();
            }

            // When Payment tab selected, fetch invoices and bind to Payments
            else if (sKey === "Payment") {
                try {
                    this.getBusyDialog();
                    const sUserID = oModel.getProperty("/UserID") || this._oLoggedInUser?.UserID || "";
                    if (!sUserID) {
                        MessageToast.show(this.i18nModel.getText("customerIDnotfoundforthisBooking") || this.getView().getModel("i18n").getResourceBundle().getText("UserIDnotfound"));
                        return;
                    }

                    const resp = await this.ajaxReadWithJQuery("HM_ManageInvoice", {
                        UserID: sUserID
                    });
                    const aInvoiceData = Array.isArray(resp?.data) ? resp.data : (resp?.data ? [resp.data] : []);

                    const aPayments = aInvoiceData.map(inv => ({
                        BookingID: inv.BookingID || inv.BookingId || "",
                        CustomerName: inv.CustomerName || "",
                        InvoiceDate: inv.InvoiceDate || inv.InvoiceDateString || "",
                        InvNo: inv.InvNo || inv.InvNumber || "",
                        TotalAmount: inv.TotalAmount || inv.GrandTotal || 0,
                        DueAmount: inv.DueAmount || inv.DueAmount || 0,
                        currency: inv.Currency || inv.currency || "",
                        PaymentGroup: inv.Status || "Others"
                    }));

                    oModel.setProperty("/Payments", aPayments);
                } catch (err) {
                    sap.m.MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("errorLoadingPayments"));
                } finally {
                    this.closeBusyDialog();
                    // Update counts for table
                    this._updateRowCount();
                }
            }

            // When Complaints tab selected, fetch complaints and bind
            else if (sKey === "Complaints") {
                await this._loadComplaints();
            }

            // When Damage tab selected, fetch damages and bind
            else if (sKey === "Damage") {
                await this._loadDamage();
            } else if (sKey === "Raised Support") {
                await this._loadSupportTickets();
            } else if (sKey === "Members") {
                await this._loadMembers();
            }
        },

        /**
         * Loads member master data (without file attachments) from HM_Memberonly
         * for the logged-in user. File content is NOT loaded here - it is
         * fetched lazily per member via HM_Documentonly (see
         * _fetchMemberDocument) when the user views/edits the document.
         */
        _loadMembers: async function () {
            const oModel = this.getView().getModel("profileData");
            this.getBusyDialog();
            try {
                const sUserID = oModel.getProperty("/UserID") || this._oLoggedInUser?.UserID || "";
                if (!sUserID) {
                    MessageToast.show(this.i18nModel.getText("customerIDnotfoundforthisBooking") || this.getView().getModel("i18n").getResourceBundle().getText("UserIDnotfound"));
                    return;
                }

                const resp = await this.ajaxReadWithJQuery("HM_Memberonly", {
                    UserID: sUserID
                });

                const aMemberData = Array.isArray(resp?.data) ? resp.data : (resp?.data ? [resp.data] : []);
                const oLoginContact = this._getMemberLoginContact();

                const aMembers = aMemberData.map(mem => {
                    const bSelf = this._isSelfMember(mem.Relation);
                    return {
                        Salutation: mem.Salutation || "",
                        Name: mem.Name || "",
                        DateOfBirth: mem.DateOfBirth || "",
                        Gender: mem.Gender || "",
                        Relation: mem.Relation || "",
                        BookingID: mem.BookingID || "",
                        MemberID: mem.MemberID || "",
                        UserID: mem.UserID || sUserID,
                        STDCode: bSelf ? (oLoginContact.STDCode || mem.STDCode || "") : (mem.STDCode || ""),
                        MobileNo: bSelf ? (oLoginContact.MobileNo || mem.MobileNo || "") : (mem.MobileNo || ""),
                        Address: bSelf ? (oLoginContact.Address || mem.Address || "") : (mem.Address || "")
                    };
                });

                oModel.setProperty("/Members", aMembers);

            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("errorLoadingMembers"));
            } finally {
                this._updateRowCount();
                this.closeBusyDialog();
            }
        },

        _loadBookings: async function () {
            const oModel = this.getView().getModel("profileData");
            const sUserID = oModel.getProperty("/UserID") || this._oLoggedInUser?.UserID || "";

            if (!sUserID) {
                MessageToast.show(this.i18nModel.getText("UserIDnotfound"));
                return;
            }

            try {
                this.getBusyDialog();
                const filter = {
                    UserID: sUserID
                };
                const response = await this.ajaxReadWithJQuery("CustomerAndPayment", filter);
                const aBookings = response?.BookingData || [];
                const mBranchGSTData = await this._loadBookingBranchGSTData(aBookings);

                const today = new Date();
                today.setHours(0, 0, 0, 0);

                // const aBookingData = aBookings.map(booking => {
                //     const startDate = booking.StartDate ? new Date(booking.StartDate) : null;
                //     const endDate = booking.EndDate ? new Date(booking.EndDate) : null;
                //     if (startDate) startDate.setHours(0, 0, 0, 0);
                //     if (endDate) endDate.setHours(0, 0, 0, 0);

                //     let bookingGroup = "Others";
                //     if (booking.Status === "Cancelled") {
                //         bookingGroup = "Cancelled";
                //     } else if (booking.Status === "Completed") {
                //         bookingGroup = "Completed";
                //     } else if (booking.Status === "New" || booking.Status === "Assigned") {
                //         if (startDate && endDate && startDate <= today && endDate >= today) {
                //             bookingGroup = "Ongoing";
                //         } else if (startDate && startDate > today) {
                //             bookingGroup = "Upcoming";
                //         }
                //     }

                //     return {
                //         bookingGroup: bookingGroup,
                //         BookingID: booking.BookingID || "",
                //         customerName: booking.CustomerName || "",
                //         BookingDate: booking.BookingDate || "",
                //         room: booking.RoomName || booking.RoomNumber || "",
                //         amount: booking.TotalAmount || booking.GrandTotal || booking.Amount || 0,
                //         currency: booking.Currency || "INR",
                //         status: booking.Status || booking.BookingStatus || "",
                //         StartDate: booking.StartDate,
                //         EndDate: booking.EndDate
                //     };
                // });

                const aBookingData = aBookings.map(booking => this._normalizeBookingData(booking, mBranchGSTData));
                oModel.setProperty("/bookings", aBookingData);
                this._updateRowCount();
            } catch (err) {
                MessageToast.show(err.message || this.getView().getModel("i18n").getResourceBundle().getText("errorLoadingBookings"));
            } finally {
                this.closeBusyDialog();
            }
        },

        _loadComplaints: async function (bSilent) {
            const oProfileModel = this.getView().getModel("profileData");
            const sUserID = oProfileModel?.getProperty("/UserID") || this._oLoggedInUser?.UserID || "";

            if (!sUserID) {
                if (!bSilent) {
                    MessageToast.show(this.i18nModel.getText("UserIDnotfound"));
                }
                return;
            }

            try {
                if (!bSilent) this.getBusyDialog();

                const aRaw = await this._readComplaintsWithBookingStatus(sUserID);

                const oBRModel = this.getOwnerComponent().getModel("sBRModel");
                const aBranchMaster = oBRModel?.getProperty("/") || [];

                const aComplainData = aRaw.map(complain => {
                    const sBranchCode = complain.BranchCode || "";
                    const oBranch = aBranchMaster.find(b => b.BranchID === sBranchCode);

                    return {
                        BookingID: complain.BookingID || "",
                        BookingStatus: complain.BookingStatus,
                        CustomerName: complain.CustomerName || "",
                        ComplaintID: complain.ComplaintID || complain.ComplainID || complain.ID || "",
                        ComplaintType: complain.ComplaintType || "",
                        Description: complain.Description || "",
                        ComplaintDescription: complain.Description || "",
                        ComplaintRaisedDate: complain.ComplaintRaisedDate || complain.RaisedDate || "",
                        ComplaintStatus: complain.Status || complain.ComplaintStatus || "",
                        BranchCode: sBranchCode,
                        BranchName: oBranch?.Name || sBranchCode,
                        RoomNo: complain.RoomNo || "",
                        FileName: complain.FileName || "",
                        FileType: complain.FileType || "",
                        File: complain.File || "",
                        ExpectedResolvedDate: complain.EstimatDate || complain.ExpectedResolvedDate || "",
                        AssignedTo: complain.AssignedBy || complain.AssignedTo || ""
                    };
                });

                oProfileModel.setProperty("/complain", aComplainData);
                oProfileModel.setProperty("/complainCount", aComplainData.length);
                oProfileModel.updateBindings(true);
            } catch (err) {
                console.error("Error loading complaints", err);
                if (!bSilent) {
                    MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("errorLoadingComplaints"));
                }
            } finally {
                if (!bSilent) {
                    this.closeBusyDialog();
                    this._updateRowCount();
                }
            }
        },

        _loadDamage: async function (bSilent) {
            const oProfileModel = this.getView().getModel("profileData");
            const sUserID = oProfileModel?.getProperty("/UserID") || this._oLoggedInUser?.UserID || "";

            if (!sUserID) {
                if (!bSilent) {
                    MessageToast.show(this.i18nModel.getText("UserIDnotfound"));
                }
                return;
            }

            try {
                this.getBusyDialog();

                // Backend returns: { success:true, data:{ HM_Damage:[...], HM_DamageItem:[...] } }
                const resp = await this.ajaxReadWithJQuery("getHM_DamageBoth", {
                    UserID: sUserID
                });


                const aHeader = resp?.data?.HM_Damage || [];
                const aItems = resp?.data?.HM_DamageItem || [];

                // Branch master for BranchName mapping
                const oBRModel = this.getOwnerComponent().getModel("sBRModel");
                const aBranchMaster = oBRModel?.getProperty("/") || [];

                const mHeaderByDamageId = new Map();
                aHeader.forEach(h => {
                    const sDamageID = h.DamageID || "";
                    if (!sDamageID) {
                        return;
                    }

                    const sBranchCode = h.BranchCode || "";
                    const oBranch = aBranchMaster.find(b => b.BranchID === sBranchCode);

                    mHeaderByDamageId.set(sDamageID, {
                        DamageID: sDamageID,
                        BookingID: h.BookingID || "",
                        UserID: h.UserID || "",
                        CustomerName: h.CustomerName || "",
                        CustomerEmail: h.CustomerEmail || "",
                        RoomNo: h.RoomNo || "",
                        Currency: (h.Currency || "").trim(),
                        Status: h.Status || "",
                        BedTypeName: h.BedTypeName || "",
                        BranchCode: sBranchCode,
                        BranchName: oBranch?.Name || sBranchCode,
                        TotalCost: h.TotalCost ?? "",
                        ReturnDamageAmount: h.ReturnDamageAmount ?? "",
                        ReturnDamageMode: h.ReturnDamageMode ?? "",
                        ReturnDamageTransactionID: h.ReturnDamageTransactionID ?? "",
                        ReturnDamageDate: h.ReturnDamageDate || null,
                        ReturningEmployeeName: h.ReturningEmployeeName || "",
                        InvoiceDate: h.InvoiceDate || null
                    });
                });

                // Build rows at item-level (one row per item). If no items for a damage, still show one row.
                const mItemsByDamageId = new Map();
                aItems.forEach(it => {
                    const sDamageID = it.DamageID || "";
                    if (!sDamageID) {
                        return;
                    }
                    if (!mItemsByDamageId.has(sDamageID)) {
                        mItemsByDamageId.set(sDamageID, []);
                    }
                    mItemsByDamageId.get(sDamageID).push(it);
                });

                const aDamageRows = [];
                for (const [sDamageID, oHeader] of mHeaderByDamageId.entries()) {
                    const aIts = mItemsByDamageId.get(sDamageID) || [];
                    if (aIts.length === 0) {
                        aDamageRows.push({
                            ...oHeader,
                            ItemID: "",
                            ItemName: "",
                            Type: "",
                            Description: "",
                            Quantity: "",
                            RecoverCost:"",
                            Cost: "",
                            ItemCurrency: ""
                        });
                    } else {
                        aIts.forEach(it => {
                            aDamageRows.push({
                                ...oHeader,
                                ItemID: it.ItemID || "",
                                ItemName: it.ItemName || "",
                                Type: it.Type || "",
                                Description: it.Description || "",
                                Quantity: it.Quantity ?? "",
                                RecoverCost: it.RecoverCost ?? "",
                                Cost: it.Cost ?? "",
                                ItemCurrency: (it.Currency || "").trim()
                            });
                        });
                    }
                }

                // In case backend returns items with DamageIDs not present in header list
                aItems.forEach(item => {
                    const sDamageID = item.DamageID || "";
                    if (sDamageID && !mHeaderByDamageId.has(sDamageID)) {
                        aDamageRows.push({
                            DamageID: sDamageID,
                            BranchCode: "",
                            BranchName: "",
                            RoomNo: "",
                            Status: "",
                            Currency: "",
                            ActualCost: "",
                            RecoverCost: item.RecoverCost,
                            ItemID: item.ItemID || "",
                            ItemName: item.ItemName || "",
                            Type: item.Type || "",
                            Description: item.Description || "",
                            Quantity: item.Quantity ?? "",
                            Cost: item.Cost ?? "",
                            ItemCurrency: (item.Currency || "").trim()
                        });
                    }
                });

                oProfileModel.setProperty("/damage", aDamageRows);
                oProfileModel.setProperty("/damageCount", aDamageRows.length);
                oProfileModel.updateBindings(true);

            } catch (err) {
                console.error("Error loading damage", err);
                if (!bSilent) {
                    MessageToast.show(err?.message || err?.responseText || this.getView().getModel("i18n").getResourceBundle().getText("errorLoadingDamage"));
                }
            } finally {
                this.closeBusyDialog();
                this._updateRowCount();
            }
        },

        onDeactivateAccountPress: function () {
            const sRole = (this.getOwnerComponent().getModel("LoginModel")?.getProperty("/Role")) ||
                this._oLoggedInUser?.Role || "";

            // Admin accounts must not be self-deactivated; only support can do it.
            if (sRole === "Admin") {
                MessageToast.show(this.i18nModel.getText("MSadminDeleteRestricted"));
                return;
            }

            const oDeactivateModel = this.getView().getModel("deactivateModel");
            if (oDeactivateModel) {
                oDeactivateModel.setProperty("/acknowledged", false);
            }

            if (!this._oDeactivateDialog) {
                Fragment.load({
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

            // The dialog is closed explicitly above; suppress the default ESC close.
            if (oEvent && typeof oEvent.preventDefault === "function") {
                oEvent.preventDefault();
            }
        },

        onDeactivateAccountAfterClose: function () {
            const oDeactivateModel = this.getView().getModel("deactivateModel");
            if (oDeactivateModel) {
                oDeactivateModel.setProperty("/acknowledged", false);
            }
        },

        onDeactivateAccountConfirm: async function () {
            if (this._bDeactivating) {
                return;
            }

            const oProfileModel = this.getView().getModel("profileData");
            const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            const sUserID = (oProfileModel && oProfileModel.getProperty("/UserID")) ||
                (oLoginModel && oLoginModel.getProperty("/UserID")) ||
                this._oLoggedInUser?.UserID || "";
            const sEmail = (oProfileModel && oProfileModel.getProperty("/email")) ||
                (oLoginModel && oLoginModel.getProperty("/EmailID")) ||
                this._oLoggedInUser?.EmailID || "";
            const sName = (oProfileModel && oProfileModel.getProperty("/name")) ||
                (oLoginModel && oLoginModel.getProperty("/UserName")) ||
                this._oLoggedInUser?.UserName || "";

            if (!sUserID) {
                MessageToast.show(this.i18nModel.getText("deactivateAccountFailed"));
                return;
            }

            this._bDeactivating = true;
            this.getBusyDialog();

            try {
                // Email/Role/Type now come from the already-loaded profile
                // model, so no extra HM_Login read is needed.
                await this.ajaxUpdateWithJQuery("HM_ActiveDeactive", {
                    data: {
                        UserName: sName || "",
                        EmailID: sEmail || "",
                        Role: (oProfileModel && oProfileModel.getProperty("/role")) || "",
                        Type: (oProfileModel && oProfileModel.getProperty("/type")) || "",
                        Status: "Inactive",
                        Password: "",
                        FileName: "",
                        FileType: "",
                        FileContent: ""
                    },
                    filters: {
                        UserID: sUserID
                    }
                });

                // Acknowledge first: only after the user dismisses this
                // message do we close the dialog and log out.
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

        /**
         * Wipes the local user model, application state and session/cache
         * memory so no deactivated account data survives in the browser.
         * The login model itself is cleared by CommonLogoutFunction.
         */
        _clearDeactivationState: function () {
            const oProfileModel = this.getView().getModel("profileData");
            if (oProfileModel) {
                oProfileModel.setData({});
            }
            sap.ui.getCore().setModel(null, "profileData");

            const oUserModel = this.getOwnerComponent().getModel("UserModel");
            if (oUserModel) {
                oUserModel.setData({});
            }

            const oUIModel = this.getOwnerComponent().getModel("UIModel");
            if (oUIModel) {
                oUIModel.setProperty("/isLoggedIn", false);
            }

            this._oLoggedInUser = {};

            try {
                sessionStorage.clear();
            } catch (e) {
                // Storage may be unavailable (private mode); nothing to clear.
            }

            // Inactivity tracking key is not removed by CommonLogoutFunction.
            localStorage.removeItem("lastActivity");
        },

        onlogout: function () {
            // clear profile model and cached user info so next login starts fresh
            // remove any profile data both locally and globally
            this.getView().getModel("profileData").setData({});
            sap.ui.getCore().setModel(null, "profileData");
            this._oLoggedInUser = {};
            const oUserModel = this.getOwnerComponent().getModel("UserModel");
            if (oUserModel) {
                oUserModel.setData({});
            }
            this._resetValidationStates()
            this.CommonLogoutFunction();
            MessageToast.show(this.i18nModel.getText("logoutSuccessful"));
        },
        clearGlobalSearch: function () {
            const oSearchField = this.byId("idGlobalSearch");

            if (oSearchField) {
                oSearchField.setValue("");
            }

            const aTables = [
                "Id_PaymentTable1",
                "Id_ProfileaTable1",
                "Id_CompmaintTable",
                "Id_DamageTable",
                "Id_MemberTable",
                "Id_SupportTable"
            ];

            aTables.forEach(function (sTableId) {
                const oTable = this.byId(sTableId);
                if (oTable) {
                    const oBinding = oTable.getBinding("items");
                    if (oBinding) {
                        oBinding.filter([]);
                    }
                }
            }.bind(this));
        },
        onGlobalSearch: function (oEvent) {
            const sQuery = oEvent.getParameter("newValue")?.toLowerCase() || "";

            const oProfileModel = this.getView().getModel("profileData");
            const sSelectedTab = oProfileModel.getProperty("/selectedTab");

            // Decide table by selected tab
            let oTable = null;
            if (sSelectedTab === "Payment") {
                oTable = this.byId("Id_PaymentTable1");
            } else if (sSelectedTab === "Booking History") {
                oTable = this.byId("Id_ProfileaTable1");
            } else if (sSelectedTab === "Complaints") {
                oTable = this.byId("Id_CompmaintTable");
            } else if (sSelectedTab === "Damage") {
                oTable = this.byId("Id_DamageTable");
            } else if (sSelectedTab === "Raised Support") {
                oTable = this.byId("Id_SupportTable");
            } else if (sSelectedTab === "Members") {
                oTable = this.byId("Id_MemberTable");
            }
            if (!oTable) {
                return;
            }

            const oBinding = oTable.getBinding("items");
            if (!oBinding) {
                return;
            }

            // Apply filters for current tab table
            const fnValueContains = function (vValue) {
                return String(vValue == null ? "" : vValue).toLowerCase().indexOf(sQuery) !== -1;
            };
            let aFilters = [];
            if (sQuery) {
                if (sSelectedTab === "Payment") {
                    aFilters = [
                        new sap.ui.model.Filter({
                            filters: [
                                new sap.ui.model.Filter("BookingID", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("InvNo", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter({ path: "InvoiceDate", test: fnValueContains }),
                                new sap.ui.model.Filter("CustomerName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter({ path: "TotalAmount", test: fnValueContains }),
                                new sap.ui.model.Filter({ path: "DueAmount", test: fnValueContains }),
                                new sap.ui.model.Filter("currency", sap.ui.model.FilterOperator.Contains, sQuery.toString())
                            ],
                            and: false
                        })
                    ];
                } else if (sSelectedTab === "Booking History") {
                    aFilters = [
                        new sap.ui.model.Filter({
                            filters: [
                                new sap.ui.model.Filter("customerName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("BookingID", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("BookingDate", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("BranchName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("PropertyType", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("room", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("status", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter({ path: "amount", test: fnValueContains }),
                                new sap.ui.model.Filter("currency", sap.ui.model.FilterOperator.Contains, sQuery.toString())
                            ],
                            and: false
                        })
                    ];
                } else if (sSelectedTab === "Complaints") {
                    aFilters = [
                        new sap.ui.model.Filter({
                            filters: [
                                new sap.ui.model.Filter("CustomerName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("BookingID", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ComplaintID", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ComplaintType", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("BranchName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("RoomNo", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ComplaintDescription", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ComplaintStatus", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ComplaintRaisedDate", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ExpectedResolvedDate", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("AssignedTo", sap.ui.model.FilterOperator.Contains, sQuery.toString())
                            ],
                            and: false
                        })
                    ];
                } else if (sSelectedTab === "Damage") {
                    aFilters = [
                        new sap.ui.model.Filter({
                            filters: [
                                new sap.ui.model.Filter("DamageID", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("BranchName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("RoomNo", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ItemName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("Type", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("Description", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter({ path: "Quantity", test: fnValueContains }),
                                new sap.ui.model.Filter({ path: "Cost", test: fnValueContains }),
                                new sap.ui.model.Filter({ path: "RecoverCost", test: fnValueContains }),
                                new sap.ui.model.Filter("Status", sap.ui.model.FilterOperator.Contains, sQuery.toString())
                            ],
                            and: false
                        })
                    ];
                } else if (sSelectedTab === "Raised Support") {
                    aFilters = [
                        new sap.ui.model.Filter({
                            filters: [
                                new sap.ui.model.Filter("TicketID", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("IssueName", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("IssueType", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("IssueDescription", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ResolvedDescription", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("CreatedDate", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("ResolvedDate", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("Status", sap.ui.model.FilterOperator.Contains, sQuery.toString())
                            ],
                            and: false
                        })
                    ];
                } else if (sSelectedTab === "Members") {
                    aFilters = [
                        new sap.ui.model.Filter({
                            filters: [
                                new sap.ui.model.Filter("Salutation", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("Name", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("Relation", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("STDCode", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("MobileNo", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter("Address", sap.ui.model.FilterOperator.Contains, sQuery.toString()),
                                new sap.ui.model.Filter({
                                    path: "DateOfBirth",
                                    test: function (sDateOfBirth) {
                                        if (!sDateOfBirth) return false;
                                        const today = new Date();
                                        const birth = new Date(sDateOfBirth);
                                        let age = today.getFullYear() - birth.getFullYear();
                                        const m = today.getMonth() - birth.getMonth();
                                        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
                                            age--;
                                        }
                                        return age.toString().includes(sQuery);
                                    }
                                })
                            ],
                            and: false
                        })
                    ];
                }
            }
            oBinding.filter(aFilters);
            this._updateRowCount();
        },

        onCountrySelectionChange: function (oEvent) {
            const oCountry = oEvent.getSource();
            const oModel = this.getView().getModel("profileData");

            utils._LCvalidateMandatoryField(oEvent);

            const oStateCB = this.byId("id_state1");
            const oCityCB = this.byId("id_city1");
            const oSTD = this.byId("id_std1");
            const oMobile = this.byId("id_phone1");

            // Clear value state
            oCountry.setValueState("None");

            /* ---------------- Reset Model ---------------- */
            ["State", "City", "STDCode", "phone"].forEach(p =>
                oModel.setProperty("/" + p, "")
            );

            /* ---------------- Reset UI ---------------- */
            oStateCB?.setSelectedKey("");
            oCityCB?.setSelectedKey("");
            oCityCB?.setValue("");
            oSTD?.setValue("");
            oMobile?.setValue("");

            oStateCB?.getBinding("items")?.filter([]);
            oCityCB?.getBinding("items")?.filter([]);

            const oItem = oCountry.getSelectedItem();
            if (!oItem) {
                oModel.setProperty("/Country", "");
                return;
            }

            const sCountryName = oItem.getText();
            const sCountryCode = oItem.getAdditionalText()?.trim();

            oModel.setProperty("/Country", sCountryName);

            /* ---------------- STD Handling (Same as MC_onChangeCountry) ---------------- */
            const aCountries = this.getOwnerComponent()
                .getModel("CountryModel")
                .getData();

            const oCountryData = aCountries.find(c => c.countryName === sCountryName);

            if (oCountryData?.stdCode) {
                oModel.setProperty("/STDCode", oCountryData.stdCode);
                oSTD.setValue(oCountryData.stdCode);

                this._onProfileSTDChange(); // ⬅ same behavior
            }

            /* ---------------- Filter States ---------------- */
            if (sCountryCode) {
                oStateCB?.getBinding("items")?.filter([
                    new sap.ui.model.Filter(
                        "countryCode",
                        sap.ui.model.FilterOperator.EQ,
                        sCountryCode
                    )
                ]);
            }
        },

        CC_onChangeState: function (oEvent) {
            const oStateCB = oEvent.getSource();
            const oModel = this.getView().getModel("profileData");
            const oItem = oStateCB.getSelectedItem();
            const sStateValue = (oStateCB.getValue() || "").trim();

            const oCityCB = this.byId("id_city1");
            const oCountryCB = this.byId("id_country1");

            // A state change invalidates the previously entered city.
            oModel.setProperty("/City", "");
            oCityCB?.setSelectedKey("");
            oCityCB?.setValue("");
            oCityCB?.getBinding("items")?.filter([]);

            if (!sStateValue) {
                oModel.setProperty("/State", "");
                oStateCB.setValueState("Error");
                return;
            }

            const sStateName = oItem ? (oItem.getKey() || oItem.getText()) : sStateValue;

            oModel.setProperty("/State", sStateName);
            oStateCB.setValueState("None");

            // Free-text states cannot filter the master city list reliably.
            if (!oItem) {
                return;
            }

            const sCountryCode = oCountryCB.getSelectedItem()?.getAdditionalText();

            // Filter cities by state + country
            oCityCB?.getBinding("items")?.filter([
                new sap.ui.model.Filter("stateName", sap.ui.model.FilterOperator.EQ, sStateName),
                new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
            ]);
        },

        _validateStateField: function () {
            const oStateCB = this.byId("id_state1");
            const oModel = this.getView().getModel("profileData");
            const oSelectedItem = oStateCB.getSelectedItem();
            const sValue = (oStateCB.getValue() || "").trim();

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

            const oModel = this.getView().getModel("profileData");
            const oItem = oEvent.getSource().getSelectedItem();

            // Clear value state on city
            oEvent.getSource().setValueState("None");

            if (!oItem) {
                oModel.setProperty("/City", "");
                // oModel.setProperty("/city", "");
                return;
            }

            const sCityName = oItem.getKey(); // or getText(), as per your binding

            // Save in model
            oModel.setProperty("/City", sCityName);
        },

        /**
         * Handles manually typed city values (Enter / focus-out).
         * Accepts BOTH dropdown values and free-text entries; only empty is invalid.
         * The selectedKey binding alone never syncs a typed value into the model,
         * so this handler keeps /City aligned with whatever the user typed/selected.
         */
        CC_onCityInputChange: function (oEvent) {
            const oCityCB = oEvent.getSource();
            const oModel = this.getView().getModel("profileData");
            const sValue = (oCityCB.getValue() || "").trim();

            if (!sValue) {
                oModel.setProperty("/City", "");
                oCityCB.setValueState("Error");
                return;
            }

            const oSelectedItem = oCityCB.getSelectedItem();
            if (oSelectedItem) {
                oModel.setProperty("/City", oSelectedItem.getKey() || oSelectedItem.getText());
            } else {
                oModel.setProperty("/City", sValue);
                // The selectedKey binding cannot match a free-text city and may
                // clear the field — re-assert the typed value so it stays visible.
                oCityCB.setValue(sValue);
            }

            oCityCB.setValueState("None");
        },

        /**
         * City validation for save: any non-empty value is valid — whether picked
         * from the dropdown or typed manually. Only empty is rejected.
         */
        _validateCityField: function () {
            const oCityCB = this.byId("id_city1");
            const sValue = (oCityCB.getValue() || "").trim();

            if (!sValue) {
                oCityCB.setValueState("Error").focus();
                return false;
            }

            oCityCB.setValueState("None");
            return true;
        },
        _onProfileSTDChange: function () {
            const oSTD = this.byId("id_std1");
            const oMobile = this.byId("id_phone1");

            const std = oSTD.getValue();
            oMobile.setValue("");

            // Dynamic mobile length
            if (std === "+91") {
                oMobile.setMaxLength(10);
            } else {
                oMobile.setMaxLength(18);
            }
        },

        _validateProfileMobile: function () {
            const oSTD = this.byId("id_std1");
            const oMobile = this.byId("id_phone1");

            // Validate the ISD selection before applying its mobile-number rule.
            if (!utils._LCstrictValidationComboBox(oSTD, "ID")) {
                return false;
            }

            const sStdCode = (oSTD.getValue() || "").replace(/\s+/g, "");
            const iMaxLength = sStdCode === "+91" ? 10 : 18;
            oMobile.setMaxLength(iMaxLength);

            return utils._LCvalidateISDmobile(oMobile, sStdCode);
        },

        MPonMobileLivechnage: function (oEvent) {
            const oInput = oEvent.getSource();
            const oSTD = this.byId("id_std1");
            //const oMobile = this.byId("id_phone1"); // not needed here

            const std1 = oSTD.getValue();
            // NOTE: do **not** clear the mobile field on every keystroke –
            // this was preventing users from typing anything.

            // Dynamic mobile length based on selected STD code
            // apply to the input itself (oInput) instead of always using oMobile
            if (std1 === "+91") {
                oInput.setMaxLength(10);
            } else {
                oInput.setMaxLength(18);
            }

            // Digits only
            let val = oInput.getValue().replace(/\D/g, "");
            oInput.setValue(val);

            const stdRaw = this.byId("id_std1").getValue() || "";
            const std = stdRaw.replace(/\s+/g, "").startsWith("+") ?
                stdRaw.replace(/\s+/g, "") :
                "+" + stdRaw.replace(/\s+/g, "");

            // Untouched empty field → no error
            if (val.length === 0) {
                oInput.setValueState("None");
                return;
            }

            if (!std) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                return;
            }

            const isValid = utils._LCvalidateISDmobile(oInput, std);

            if (!isValid) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("mobileNoValueState"));
            } else {
                oInput.setValueState("None");
            }
        },

        _prepareBranchComboData: function (aBookingData) {

            if (!Array.isArray(aBookingData)) {
                return [];
            }
            // 1. Filter only Assigned bookings
            const aAssigned = aBookingData.filter(b => b.Status?.toLowerCase() === "assigned");

            // 2. Extract unique BranchCodes
            const aUniqueBranchCodes = [
                ...new Set(
                    aAssigned
                        .map(b => b.BranchCode)
                        .filter(Boolean)
                )
            ];
            // 3. Get Branch Master data from global model
            const oBRModel = this.getOwnerComponent().getModel("sBRModel");
            const aBranchMaster = oBRModel?.getProperty("/") || [];
            // 4. Map BranchCode → BranchName
            const aFinal = aUniqueBranchCodes.map(code => {
                const branchObj = aBranchMaster.find(b => b.BranchID === code);
                return {
                    BranchCode: code,
                    BranchName: branchObj?.Name || code
                };
            });
            return aFinal;
        },
        _prepareAssignedRoomData: function (aBookingData) {
            if (!Array.isArray(aBookingData)) {
                return [];
            }

            const oUnique = new Set();
            return aBookingData
                .filter(function (oBooking) {
                    return oBooking.Status?.toLowerCase() === "assigned" && oBooking.BranchCode && oBooking.RoomNo;
                })
                .map(function (oBooking) {
                    return {
                        BranchCode: String(oBooking.BranchCode || "").trim(),
                        RoomNo: String(oBooking.RoomNo || "").trim()
                    };
                })
                .filter(function (oRoom) {
                    if (!oRoom.BranchCode || !oRoom.RoomNo) {
                        return false;
                    }
                    const sKey = oRoom.BranchCode + "|" + oRoom.RoomNo;
                    if (oUnique.has(sKey)) {
                        return false;
                    }
                    oUnique.add(sKey);
                    return true;
                });
        },

        _setComplaintRoomComboData: function (sBranchCode, sSelectedRoomNo) {
            const oView = this.getView();
            const oProfileModel = oView.getModel("profileData");
            const oTempModel = oView.getModel("complaintTemp");

            if (!oProfileModel || !oTempModel) {
                return;
            }

            const sBranch = (sBranchCode || "").trim();
            const sRoomNo = (sSelectedRoomNo || "").trim();
            const aAssignedRooms = oProfileModel.getProperty("/AsgnRoomNo") || [];
            const aRoomCombo = sBranch ? aAssignedRooms
                .filter(function (oRoom) {
                    return oRoom.BranchCode === sBranch;
                })
                .map(function (oRoom) {
                    return {
                        RoomNo: oRoom.RoomNo
                    };
                }) : [];

            oTempModel.setProperty("/RoomCombo", aRoomCombo);

            let sNewRoom = sRoomNo;
            if (aRoomCombo.length === 1) {
                sNewRoom = aRoomCombo[0].RoomNo;
            } else {
                const bValidRoom = sRoomNo && aRoomCombo.some(function (oRoom) {
                    return oRoom.RoomNo === sRoomNo;
                });
                if (!bValidRoom) sNewRoom = "";
            }

            oTempModel.setProperty("/RoomNo", sNewRoom);

            const oRoomCombo = this._getComplaintControl("idComplaintRoom");
            if (oRoomCombo) {
                oRoomCombo.setEditable(aRoomCombo.length !== 1);
                // oRoomCombo.isEditMode(aRoomCombo.length !== 1);
            }

            // Re-filter Customer Name / Booking ID for the resolved room
            this._applyComplaintCustomerFilter(sNewRoom);
        },

        // Full (branch level) customer + booking list returned by the last search
        _getComplaintCustomerData: function () {
            return Array.isArray(this._aComplaintCustomerData) ?
                this._aComplaintCustomerData : [];
        },

        // BookingIDs of the logged-in user's assigned bookings for one room
        _getBookingIDsForRoom: function (sRoomNo) {
            const oProfileModel = this.getView().getModel("profileData");
            const aBookings = oProfileModel?.getProperty("/bookings") || [];
            const sRoom = String(sRoomNo || "").trim();
            const sBranch = String(this.BranchCode || "").trim();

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
            const oCombo = this._getComplaintControl(sId);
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
            const oTempModel = this.getView().getModel("complaintTemp");
            if (oTempModel) {
                oTempModel.setProperty("/CustomerName", "");
                oTempModel.setProperty("/BookingID", "");
            }

            ["MP_id_AddCustComboBox", "MP_id_AddBooking"].forEach(function (sId) {
                const oCombo = this._getComplaintControl(sId);
                if (oCombo) {
                    oCombo.setSelectedKey("");
                    oCombo.setValue("");
                    oCombo.setEditable(true);
                    oCombo.setValueState("None");
                }
            }, this);
        },

        /**
         * Filters the Customer Name + Booking ID ComboBoxes by the selected room.
         * When the filtered data leaves a single option, the field is auto filled
         * and locked (non editable), same behaviour as Branch / Room No.
         */
        _applyComplaintCustomerFilter: function (sRoomNo) {
            const oView = this.getView();
            const oTempModel = oView.getModel("complaintTemp");
            const aAll = this._getComplaintCustomerData();

            // Customer data not loaded yet → nothing to filter
            if (!oTempModel || !aAll.length) {
                return;
            }

            const sRoom = String(sRoomNo || "").trim();

            const bRoomInData = aAll.some(function (oItem) {
                return String(oItem.RoomNo || "").trim() !== "";
            });

            let aFiltered;

            if (!sRoom) {
                aFiltered = aAll.slice();
            } else if (bRoomInData) {
                // Service already returns the room of every booking
                aFiltered = aAll.filter(function (oItem) {
                    return String(oItem.RoomNo || "").trim() === sRoom;
                });
            } else {
                // Fallback: resolve the room via the profile's own booking list
                const aRoomBookingIDs = this._getBookingIDsForRoom(sRoom);
                aFiltered = aRoomBookingIDs.length ?
                    aAll.filter(function (oItem) {
                        return aRoomBookingIDs.indexOf(String(oItem.BookingID || "").trim()) > -1;
                    }) : aAll.slice();
            }

            // Never leave the user with an empty dropdown
            if (!aFiltered.length) {
                aFiltered = aAll.slice();
            }

            let oCustomerModel = oView.getModel("customerbookingdata");
            if (!oCustomerModel) {
                oCustomerModel = new JSONModel([]);
                oView.setModel(oCustomerModel, "customerbookingdata");
            }
            oCustomerModel.setData(aFiltered);

            const aCustomers = [...new Set(aFiltered
                .map(function (oItem) { return oItem.CustomerName; })
                .filter(Boolean))];

            const aBookingIDs = [...new Set(aFiltered
                .map(function (oItem) { return oItem.BookingID; })
                .filter(Boolean))];

            let sCustomer = String(oTempModel.getProperty("/CustomerName") || "").trim();
            let sBookingID = String(oTempModel.getProperty("/BookingID") || "").trim();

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
            this._openComplaintDialog(); // no data → create mode
        },

        _openComplaintDialog: async function (oComplaintData) {
            if (this._bOpeningComplaintDialog) {
                return;
            }

            const oView = this.getView();
            const oTempModel = oView.getModel("complaintTemp");
            const oProfileModel = oView.getModel("profileData");

            // Never reuse the previous dialog's customer/booking data
            this._aComplaintCustomerData = [];
            oView.setModel(new JSONModel([]), "customerbookingdata");

            if (oComplaintData) {

                oProfileModel.setProperty(
                    "/selectedBranchCode",
                    oComplaintData.BranchCode?.trim() || ""
                );
                // Get raw file data – could be byte array, Buffer object, or base64 string
                let rawFile = oComplaintData.File || oComplaintData.FileContent || "";
                let base64File = "";
                let fileSize = 0;

                if (rawFile) {
                    // Handle Buffer-like object
                    if (
                        typeof rawFile === "object" &&
                        rawFile.data &&
                        Array.isArray(rawFile.data)
                    ) {
                        rawFile = rawFile.data;
                    }

                    if (Array.isArray(rawFile)) {

                        // Convert byte array to base64
                        const byteArray = new Uint8Array(rawFile);
                        fileSize = byteArray.length;

                        let binary = "";

                        for (let i = 0; i < byteArray.length; i++) {
                            binary += String.fromCharCode(byteArray[i]);
                        }

                        base64File = btoa(binary);

                    } else if (typeof rawFile === "string" && rawFile) {

                        // Already base64
                        base64File = rawFile;
                        fileSize = Math.ceil(rawFile.length * 0.75);
                    }
                }

                const sExistingFileName = oComplaintData.FileName || "";
                const sExistingFileType = oComplaintData.FileType || "";

                const aDocuments = sExistingFileName ?
                    [{
                        FileName: sExistingFileName,
                        DocumentType: sExistingFileType,
                        FileType: sExistingFileType,
                        File: base64File,
                        Base64: base64File,
                        size: fileSize,
                        // DocType: "Attachment"
                    }] :
                    [];

                // Set edit data
                oTempModel.setData({
                    ComplaintID: oComplaintData.ComplaintID || "",
                    ComplaintType: oComplaintData.ComplaintType || "",
                    RoomNo: oComplaintData.RoomNo || "",
                    RoomCombo: [],
                    Description: oComplaintData.Description || oComplaintData.ComplaintDescription || "",
                    BranchCode: oComplaintData.BranchCode?.trim() || "",
                    CustomerName: oComplaintData.CustomerName || "",
                    BookingID: oComplaintData.BookingID || "",
                    FileName: sExistingFileName,
                    FileType: sExistingFileType,
                    FileContent: base64File,
                    Documents: aDocuments,
                    isEditMode: true
                });

                // Store selected branch globally
                this.BranchCode = oComplaintData.BranchCode?.trim() || "";

                // Load room combo
                this._setComplaintRoomComboData(
                    oTempModel.getProperty("/BranchCode"),
                    oTempModel.getProperty("/RoomNo")
                );

                // Load customer booking data
                if (this.BranchCode) {

                    this.onSearch().then((aCustomers) => {
                        if (!aCustomers) return;

                        const sCustomerName =
                            (oComplaintData.CustomerName || "").trim();

                        const sBookingID =
                            (oComplaintData.BookingID || "").trim();

                        // Update model
                        oTempModel.setProperty("/CustomerName", sCustomerName);
                        oTempModel.setProperty("/BookingID", sBookingID);

                        // Re-apply room based filter + lock for the saved room
                        this._applyComplaintCustomerFilter(
                            oTempModel.getProperty("/RoomNo")
                        );

                        sap.ui.getCore().applyChanges();

                        // Get controls
                        const oCustomerCombo =
                            this._getComplaintControl("MP_id_AddCustComboBox");

                        const oBookingCombo =
                            this._getComplaintControl("MP_id_AddBooking");

                        // Force selected keys
                        if (oCustomerCombo && sCustomerName) {
                            oCustomerCombo.setSelectedKey(sCustomerName);
                            oCustomerCombo.setValue(sCustomerName);
                        }

                        if (oBookingCombo && sBookingID) {
                            oBookingCombo.setSelectedKey(sBookingID);
                            oBookingCombo.setValue(sBookingID);
                        }

                    });
                }

            } else {

                const aBranches = oProfileModel.getProperty("/BranchCombo") || [];

                const sDefaultBranchCode =
                    aBranches.length === 1 ?
                        aBranches[0].BranchCode :
                        "";

                // Reset for new complaint
                oTempModel.setData({
                    ComplaintID: "",
                    ComplaintType: "",
                    RoomNo: "",
                    RoomCombo: [],
                    Description: "",
                    BranchCode: sDefaultBranchCode,
                    CustomerName: "",
                    BookingID: "",
                    FileName: "",
                    FileType: "",
                    FileContent: "",
                    Documents: [],
                    isEditMode: false
                });

                this.BranchCode = sDefaultBranchCode;
                this._setComplaintRoomComboData(sDefaultBranchCode, "");
            }

            const fnUpdateUI = () => {

                const aBranches =
                    oProfileModel.getProperty("/BranchCombo") || [];

                const oBranchCombo =
                    this._getComplaintControl("idBranchCombo");

                if (oBranchCombo) {
                    oBranchCombo.setEditable(aBranches.length !== 1);
                }

                const aRooms =
                    oTempModel.getProperty("/RoomCombo") || [];

                const oRoomCombo =
                    this._getComplaintControl("idComplaintRoom");

                if (oRoomCombo) {
                    oRoomCombo.setEditable(aRooms.length !== 1);
                }
            };

            this._bOpeningComplaintDialog = true;
            try {
                if (!oComplaintData && this.BranchCode && !await this.onSearch(true)) {
                    return;
                }
                const oDialog = this._oComplaintDialog || await this.loadFragment({
                    id: "complaintDialog",
                    name: "sap.ui.com.project1.fragment.Complaint"
                });
                if (oView.bIsDestroyed) {
                    return;
                }

                this._oComplaintDialog = oDialog;
                oDialog.setTitle(this.getI18nText(oComplaintData ? "editComplaint" : "raiseNewComplaint"));
                oDialog.open();
                this._resetComplaintValidationStates();
                fnUpdateUI();
                if (!oComplaintData && this.BranchCode) {
                    this._applyComplaintCustomerFilter(oTempModel.getProperty("/RoomNo"));
                }
            } catch (oError) {
                if (!oView.bIsDestroyed) {
                    console.error("Failed to open complaint dialog:", oError);
                    MessageToast.show(this.getI18nText("unableLoadComplaints"));
                }
            } finally {
                this._bOpeningComplaintDialog = false;
            }
        },

        onCloseComplaintDialog: function () {

            if (this._oComplaintDialog) {
                this._oComplaintDialog.close();
            }

            if (this._oComplaintPreviewDialog) {
                this._oComplaintPreviewDialog.close();
            }

            if (this._oComplaintPreviewUrl) {
                URL.revokeObjectURL(this._oComplaintPreviewUrl);
                this._oComplaintPreviewUrl = null;
            }

            // Reset complaintTemp model
            const oTempModel = this.getView().getModel("complaintTemp");
            if (oTempModel) {
                oTempModel.setData({
                    ComplaintID: "",
                    ComplaintType: "",
                    RoomNo: "",
                    RoomCombo: [],
                    Description: "",
                    BranchCode: "",
                    FileName: "",
                    FileType: "",
                    FileContent: "",
                    BookingID: "",
                    CustomerName: "",
                    Documents: [],
                    isEditMode: false
                });
            }

            // Force clear ComboBox manual input
            const oBranchCombo = this._getComplaintControl("idBranchCombo");
            if (oBranchCombo) {
                oBranchCombo.setValue("");
                oBranchCombo.setSelectedKey("");
            }
            const oRoomCombo = this._getComplaintControl("idComplaintRoom");
            if (oRoomCombo) {
                oRoomCombo.setValue("");
                oRoomCombo.setSelectedKey("");
                oRoomCombo.setEditable(true);
            }

            // Drop cached customer data and unlock Customer Name / Booking ID
            this._aComplaintCustomerData = [];
            this._clearComplaintCustomerBooking();

            this._resetComplaintValidationStates();
        },
        _getComplaintControl: function (sId) {
            return Fragment.byId(this.createId("complaintDialog"), sId);
        },
        _resetComplaintValidationStates: function () {

            const aControls = [
                this._getComplaintControl("idBranchCombo"), // ← Added
                this._getComplaintControl("idComplaintType"),
                this._getComplaintControl("idComplaintRoom"),
                this._getComplaintControl("idComplaintDesc"),
                this._getComplaintControl("MP_id_AddCustComboBox"),
                this._getComplaintControl("MP_id_AddBooking")

            ];

            aControls.forEach(function (oControl) {
                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                    // oControl.setValueStateText("");
                }
            });
        },

        onExit: function () {
            if (this._oComplaintDialog) {
                this._oComplaintDialog.destroy();
                this._oComplaintDialog = null;
            }

            if (this._oComplaintPreviewDialog) {
                this._oComplaintPreviewDialog.destroy();
                this._oComplaintPreviewDialog = null;
            }

            if (this._oSupportRequestDialog) {
                this._oSupportRequestDialog.destroy();
                this._oSupportRequestDialog = null;
            }

            if (this._oSupportImageDialog) {
                this._oSupportImageDialog.destroy();
                this._oSupportImageDialog = null;
            }
        },
        onComplaintTypeChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },
        onComplaintRoomChange: function (oEvent) {
            const oRoomCombo = oEvent.getSource();
            const bValidRoom = utils._LCstrictValidationComboBox(oEvent);
            const sRoomNo = bValidRoom ? oRoomCombo.getSelectedKey() : "";

            const oTempModel = this.getView().getModel("complaintTemp");
            if (oTempModel) {
                oTempModel.setProperty("/RoomNo", sRoomNo);
            }

            if (!sRoomNo) {
                // Invalid / cleared room → reset dependent fields
                this._clearComplaintCustomerBooking();
                return;
            }

            // Filter + lock Customer Name and Booking ID for this room
            this._applyComplaintCustomerFilter(sRoomNo);
        },
        onComplaintDescLiveChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        onComplaintFileChange: async function (oEvent) {
            const oUploader = oEvent.getSource();
            const file = oEvent.getParameter("files")[0];
            if (!file) return;

            const aAllowedMimeTypes = [
                "image/jpeg",
                "image/jpg",
                "image/png",
                "image/webp"
            ];
            if (file.type && !aAllowedMimeTypes.includes(file.type)) {
                MessageToast.show(this.i18nModel.getText("OnlyJPGPNGWEBPfilesareallowed"));
                oUploader.clear();
                return;
            }

            const oComplaintType = this._getComplaintControl("idComplaintType");
            const sComplaintType = oComplaintType ? oComplaintType.getValue() : "";
            const oSelectedItem = oComplaintType ? oComplaintType.getSelectedItem() : null;
            const sComplaintTypeText = oSelectedItem ? oSelectedItem.getText() : (sComplaintType || "Complaint");

            const oTempModel = this.getView().getModel("complaintTemp");

            // Add temporary processing row with busy indicator
            oTempModel.setProperty("/Documents", [{
                FileName: "",
                size: 0,
                ProcessingActive: true
            }]);

            let processedFile = file;
            const MAX_SIZE_KB = 400;
            const iMaxSizeBytes = MAX_SIZE_KB * 1024;
            const isImage = file.type.startsWith("image/");

            try {
                if (file.size > iMaxSizeBytes && isImage) {
                    if (typeof imageCompression === "undefined") {
                        throw new Error("Compression library missing");
                    }
                    this.getBusyDialog();
                    try {
                        const options = {
                            maxSizeMB: (MAX_SIZE_KB - 10) / 1024,
                            maxWidthOrHeight: 1920,
                            useWebWorker: true,
                            initialQuality: 0.95
                        };
                        processedFile = await imageCompression(file, options);
                    } finally {
                        this.closeBusyDialog();
                    }

                    if (processedFile.size > iMaxSizeBytes) {
                        throw new Error(file.name + " could not be compressed below 400 KB.");
                    }
                } else if (file.size > iMaxSizeBytes && !isImage) {
                    throw new Error("Only images can be compressed");
                }

                const base64 = await new Promise(function (resolve, reject) {
                    const reader = new FileReader();
                    reader.onload = function () { resolve(reader.result.split(",")[1]); };
                    reader.onerror = reject;
                    reader.readAsDataURL(processedFile);
                });

                const sExt = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
                const sGeneratedFileName = sComplaintTypeText + "." + sExt;

                const oDoc = {
                    FileName: sGeneratedFileName,
                    DocumentType: processedFile.type,
                    FileType: processedFile.type,
                    File: base64,
                    Base64: base64,
                    size: processedFile.size,
                    originalName: file.name,
                    ProcessingActive: false
                };

                oTempModel.setProperty("/Documents", [oDoc]);
                oTempModel.setProperty("/FileName", sGeneratedFileName);
                oTempModel.setProperty("/FileType", processedFile.type);
                oTempModel.setProperty("/FileContent", base64);
                oTempModel.refresh(true);

            } catch (err) {
                oTempModel.setProperty("/Documents", []);
                oTempModel.setProperty("/FileName", "");
                oTempModel.setProperty("/FileType", "");
                oTempModel.setProperty("/FileContent", "");
                console.error(err);
                MessageBox.error(err.message || this.getView().getModel("i18n").getResourceBundle().getText("compressionFailedTry"), {
                    styleClass: "myUnifiedBtn"
                });
            } finally {
                oUploader.clear();
            }
        },
        onComplaintDeleteDoc: function () {
            const oTempModel = this.getView().getModel("complaintTemp");
            oTempModel.setProperty("/Documents", []);
            oTempModel.setProperty("/FileName", "");
            oTempModel.setProperty("/FileType", "");
            oTempModel.setProperty("/FileContent", "");

            const oUploader = this._getComplaintControl("idComplaintFileUploader");
            if (oUploader) {
                oUploader.clear();
            }
        },
        onComplaintPreviewDoc: function (oEvent) {
            const autoDecodeBase64 = function (sBase64) {
                if (!sBase64 || typeof sBase64 !== "string") {
                    return "";
                }
                let sDecoded = sBase64.replace(/\s/g, "");
                let sLast = sDecoded;
                for (let i = 0; i < 5; i++) {
                    try {
                        if (
                            sLast.startsWith("iVB") ||
                            sLast.startsWith("/9j")
                        ) {
                            return sLast;
                        }
                        sLast = atob(sLast);
                    } catch (e) {
                        break;
                    }
                }
                return sLast;
            };

            const oDoc = oEvent.getSource().getBindingContext("complaintTemp")?.getObject();
            if (!oDoc || !(oDoc.File || oDoc.Base64)) {
                MessageToast.show(this.i18nModel.getText("Nodocumenttopreview"));
                return;
            }

            const sBase64 = autoDecodeBase64(oDoc.File || oDoc.Base64);
            let sMimeType = oDoc.DocumentType || oDoc.FileType || "application/octet-stream";
            if (!oDoc.DocumentType && !oDoc.FileType) {
                if (sBase64.startsWith("iVB")) sMimeType = "image/png";
                else if (sBase64.startsWith("/9j")) sMimeType = "image/jpeg";
            }

            if (sMimeType.startsWith("image/")) {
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

            MessageToast.show(this.i18nModel.getText("Previewnotsupportedforthisfiletype"));
        },
        onSaveComplaint: async function () {
            const oView = this.getView();
            const oTempModel = oView.getModel("complaintTemp");
            const oData = oTempModel.getData();
            const oComplaintType = this._getComplaintControl("idComplaintType");
            const oRoomNo = this._getComplaintControl("idComplaintRoom");
            const oDescription = this._getComplaintControl("idComplaintDesc");
            const oBranchCombo = this._getComplaintControl("idBranchCombo");
            const oBookingID = this._getComplaintControl("MP_id_AddBooking");
            const oCustomerName = this._getComplaintControl("MP_id_AddCustComboBox");
            if (!utils._LCstrictValidationComboBox(oBranchCombo, "ID") ||
                !utils._LCstrictValidationComboBox(oRoomNo, "ID") ||
                !utils._LCstrictValidationComboBox(oCustomerName, "ID") ||
                !utils._LCstrictValidationComboBox(oBookingID, "ID") ||
                !utils._LCvalidateMandatoryField(oComplaintType, "ID") ||
                !utils._LCvalidateMandatoryField(oDescription, "ID")) {
                MessageToast.show(this.i18nModel.getText("Pleasefillallrequiredfields"));
                return;
            }
            const sUserID = this._oLoggedInUser.UserID;
            const sUserName = this._oLoggedInUser.UserName; // RaisedBy
            const sCustomerEmail = String(this._oLoggedInUser.EmailID || "").trim();

            const sToday = new Date().toISOString().split("T")[0];

            const sComplaintType = oComplaintType.getValue();
            const sBranchCode = oBranchCombo.getSelectedKey();
            const sBranchName = oBranchCombo.getSelectedItem()?.getText();

            this.getBusyDialog();

            var loginResponse = await this.ajaxReadWithJQuery("HM_StaffEmailIDs", {
                BranchCode: sBranchCode
            });

            const emailIds = (loginResponse.data || [])
                .map(item => item.EmailID?.trim())
                .filter(Boolean)
                .join(",");

            const payloadData = {
                UserID: sUserID,
                RaisedBy: sUserName,
                ComplaintType: sComplaintType,
                Description: oData.Description,
                Status: "Pending",
                ComplaintRaisedDate: sToday,
                RoomNo: oData.RoomNo,
                BranchCode: sBranchCode, // ← from ComboBox ONLY
                FileName: oData.FileName || "",
                FileType: oData.FileType || "",
                File: oData.FileContent || "",
                BookingID: oData.BookingID,
                CustomerName: oData.CustomerName,
                CustomerEmail: sCustomerEmail,
                emailIds: emailIds,
                BranchName: sBranchName,
                ccmailids: sCustomerEmail,
                Updated:false

            };

            let payload;
            if (oData.ComplaintID) {
                payload = {
                    data: {
                        ComplaintType: sComplaintType,
                        Description: oData.Description,
                        CustomerName: oData.CustomerName,
                        CustomerEmail: sCustomerEmail,
                        BookingID: oData.BookingID,
                        RoomNo: oData.RoomNo,
                        BranchCode: sBranchCode, // ← also here
                        FileName: oData.FileName || "",
                        FileType: oData.FileType || "",
                        File: oData.FileContent || "",
                        emailIds: emailIds,
                        BranchName: sBranchName,
                        ccmailids: sCustomerEmail,
                        Updated:true,
                        Status: "Pending",
                    },
                    filters: {
                        ComplaintID: oData.ComplaintID
                    }
                };
            } else {
                payload = {
                    data: payloadData
                };
            }

            try {

                let response;
                if (oData.ComplaintID) {
                    if (!await this._validateComplaintBookingForUpdate(oView.getModel("profileData"), oData.ComplaintID)) {
                        return;
                    }
                    response = await this.ajaxUpdateWithJQuery("HM_Complaint", payload);
                } else {
                    response = await this.ajaxCreateWithJQuery("HM_Complaint", payload);
                }
                this._oComplaintDialog.close();

                const sSuccessMsg = oData.ComplaintID ?
                    (this.i18nModel.getText("complaintUpdatedSuccessfully")) :
                    (this.i18nModel.getText("complaintSavedSuccessfully"));
                MessageToast.show(sSuccessMsg);
                oView.getModel("profileData")?.setProperty("/selectedTab", "Complaints");
                this.byId("id_tabBar1")?.setSelectedKey("Complaints");
                await this._refreshComplaints();

                this.closeBusyDialog();

            } catch (err) {
                console.error("AJAX error:", err);
                if (err.responseJSON) {
                    console.error("Server message:", err.responseJSON.message);
                }
                MessageToast.show(this.i18nModel.getText("errorSavingComplaint") || this.getView().getModel("i18n").getResourceBundle().getText("errorSavingComplaint"));
            } finally {
                this.closeBusyDialog();
            }
        },
        // Helper to refresh complaints table after save
        _refreshComplaints: async function () {
            // Backward-compatible: keep existing call sites after save/update
            await this._loadComplaints(true);
        },

        onPressComplaintRow: function (oEvent) {
            const oContext = oEvent.getSource().getBindingContext("profileData");
            const oComplaint = oContext.getObject();

            const status = (oComplaint.ComplaintStatus || "").trim().toLowerCase();

            const aBlockedStatuses = ["in progress", "resolved"];

            if (aBlockedStatuses.includes(status)) {
                MessageToast.show(
                    this.i18nModel.getText("ComplaintswithstatusInProgressResolvedcannotbeedited")
                );
                return;
            }
            if (!Formatter.canEditComplaintForBooking(oComplaint.BookingStatus)) {
                return;
            }
            this._openComplaintDialog(oComplaint);
        },

        onComBranch: async function (oEvent) {
            const oCombo = oEvent.getSource();
            const sBranchCode = utils._LCstrictValidationComboBox(oCombo, "ID") ? oCombo.getSelectedKey() : "";
            const oView = this.getView();
            const oTemp = oView.getModel("complaintTemp");
            const oDraft = oTemp.getData();
            const bCheck = !!sBranchCode && !oDraft.isEditMode && oView.getModel("profileData").getProperty("/BranchCombo")?.length > 1;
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
            const oProfile = oView.getModel("profileData");
            const sBranchCode = this.BranchCode;
            const sUserID = oProfile.getProperty("/UserID") || oProfile.getProperty("/EmployeeID") || this._oLoggedInUser?.UserID;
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
                    const sBranchName = oProfile.getProperty("/BranchCombo")?.find(oBranch =>
                        oBranch.BranchCode === sBranchCode && oBranch.BranchName !== sBranchCode)?.BranchName
                        || oProfile.getProperty("/bookings")?.find(oBooking => oBooking.BranchCode === sBranchCode)?.BranchName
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
            const oCombo = oEvent.getSource();
            const sCustomer = oCombo.getSelectedKey();

            const aData = this.getView().getModel("customerbookingdata").getData() || [];
            const oSelected = aData.find(item =>
                item.CustomerName === sCustomer
            );

            if (oSelected) {
                const oTempModel = this.getView().getModel("complaintTemp");
                oTempModel.setProperty("/CustomerName", oSelected.CustomerName);
                oTempModel.setProperty("/BookingID", oSelected.BookingID);
            }
        },

        onChangeBookingID: function (oEvent) {
            utils._LCstrictValidationComboBox(oEvent);

            const oCombo = oEvent.getSource();
            const sBookingID = oCombo.getSelectedKey();
            const aData = this.getView().getModel("customerbookingdata").getData() || [];
            const oSelected = aData.find(item =>
                item.BookingID === sBookingID
            );

            if (oSelected) {
                const oTempModel = this.getView().getModel("complaintTemp");
                oTempModel.setProperty("/BookingID", oSelected.BookingID);
                oTempModel.setProperty("/CustomerName", oSelected.CustomerName);
            }
        },

        HF_viewimage: async function (oEvent) {
            function autoDecodeBase64(b64) {
                if (!b64) {
                    return "";
                }

                b64 = b64.replace(/\s/g, "");

                let last = b64;

                for (let i = 0; i < 5; i++) {
                    try {
                        if (
                            last.startsWith("iVB") ||   // PNG
                            last.startsWith("/9j") ||   // JPG / JPEG
                            last.startsWith("UklGR") || // WEBP
                            last.startsWith("JVBER")    // PDF
                        ) {
                            return last;
                        }

                        last = atob(last);
                    } catch (e) {
                        break;
                    }
                }

                return last;
            }

            const oRow = oEvent
                .getSource()
                .getBindingContext("profileData")
                ?.getObject();

            if (!oRow || !oRow.MemberID) {
                sap.m.MessageToast.show(
                    this.i18nModel.getText("noDocumentFoundforthismember") || this.getView().getModel("i18n").getResourceBundle().getText("Nodocumentavailable")
                );
                return;
            }

            // The member list is loaded without attachments, so the document
            // of this row is fetched here, on demand, strictly by its MemberID.
            let oData = {};

            this.getBusyDialog();
            try {
                oData = await this._fetchMemberDocument(oRow.MemberID);
            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText || this.getView().getModel("i18n").getResourceBundle().getText("nodocfound"));
                return;
            } finally {
                this.closeBusyDialog();
            }

            if (!oData || !oData.Attachment) {
                sap.m.MessageToast.show(
                    this.i18nModel.getText("noDocumentFoundforthismember") || this.getView().getModel("i18n").getResourceBundle().getText("nodocfound")
                );
                return;
            }

            const sBase64 = autoDecodeBase64(oData.Attachment);

            let sMimeType = oData.FileType || "application/octet-stream";

            if (sBase64.startsWith("iVB")) {
                sMimeType = "image/png";
            } else if (sBase64.startsWith("/9j")) {
                sMimeType = "image/jpeg";
            } else if (sBase64.startsWith("UklGR")) {
                sMimeType = "image/webp";
            } else if (sBase64.startsWith("JVBER")) {
                sMimeType = "application/pdf";
            }

            const sFileName = oData.FileName || "Document Preview";

            this._sPreviewFileName = sFileName;
            this._sPreviewMimeType = sMimeType;
            this._sPreviewBase64 = sBase64;

            // Destroy old dialog every time, same as admin preview
            if (this._oPreviewDialog) {
                this._oPreviewDialog.destroy();
                this._oPreviewDialog = null;
            }

            // Load reusable preview fragment
            this._oPreviewDialog = await sap.ui.core.Fragment.load({
                id: this.getView().getId(),
                name: "sap.ui.com.project1.fragment.DocumentPreview",
                controller: this
            });

            this.getView().addDependent(this._oPreviewDialog);

            const oDialog = sap.ui.core.Fragment.byId(
                this.getView().getId(),
                "previewDialog"
            );

            const oImage = sap.ui.core.Fragment.byId(
                this.getView().getId(),
                "previewImage"
            );

            const oHtml = sap.ui.core.Fragment.byId(
                this.getView().getId(),
                "previewHtml"
            );

            oDialog.setTitle(sFileName);

            oImage.setVisible(false);
            oImage.setSrc("");

            oHtml.setVisible(false);
            oHtml.setContent("");

            // Cleanup old PDF blob URL
            if (this._pdfBlobUrl) {
                URL.revokeObjectURL(this._pdfBlobUrl);
                this._pdfBlobUrl = null;
            }

            // ================= IMAGE PREVIEW =================
            if (sMimeType.startsWith("image/")) {
                const sImageSrc = `data:${sMimeType};base64,${sBase64}`;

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

                    oDialog.setContentWidth(finalWidth + "px");
                    oDialog.setContentHeight(finalHeight + "px");

                    oImage.setSrc(sImageSrc);
                    oImage.setVisible(true);

                    oDialog.open();
                }.bind(this);

                oImg.onerror = function () {
                    sap.m.MessageToast.show(this.i18nModel.getText("previewimage"));
                };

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

                const blob = new Blob(byteArrays, {
                    type: "application/pdf"
                });

                const sBlobUrl = URL.createObjectURL(blob);
                this._pdfBlobUrl = sBlobUrl;

                // Mobile: directly download PDF
                if (sap.ui.Device.system.phone) {
                    const oLink = document.createElement("a");

                    oLink.href = sBlobUrl;
                    oLink.download = sFileName;
                    document.body.appendChild(oLink);
                    oLink.click();
                    document.body.removeChild(oLink);

                    sap.m.MessageToast.show(this.i18nModel.getText("fileDownloaded"));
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
                oHtml.setVisible(true);

                oDialog.open();
                return;
            }

            // Unsupported preview, but try download
            this.onDownloadPreview();
            sap.m.MessageToast.show(this.i18nModel.getText("Previewnotsupported"));
        },

        onDownloadPreview: function () {
            if (!this._sPreviewBase64) {
                sap.m.MessageToast.show(this.i18nModel.getText("Nofileavailablefordownload"));
                return;
            }

            let sDownloadUrl = "";

            // PDF
            if (this._sPreviewMimeType === "application/pdf") {
                if (!this._pdfBlobUrl) {
                    const byteCharacters = atob(this._sPreviewBase64);
                    const byteArrays = [];

                    for (let offset = 0; offset < byteCharacters.length; offset += 512) {
                        const slice = byteCharacters.slice(offset, offset + 512);
                        const byteNumbers = new Array(slice.length);

                        for (let i = 0; i < slice.length; i++) {
                            byteNumbers[i] = slice.charCodeAt(i);
                        }

                        byteArrays.push(new Uint8Array(byteNumbers));
                    }

                    const blob = new Blob(byteArrays, {
                        type: "application/pdf"
                    });

                    this._pdfBlobUrl = URL.createObjectURL(blob);
                }

                sDownloadUrl = this._pdfBlobUrl;
            }

            // IMAGE
            else if (this._sPreviewMimeType && this._sPreviewMimeType.startsWith("image/")) {
                sDownloadUrl = `data:${this._sPreviewMimeType};base64,${this._sPreviewBase64}`;
            }

            // Generic fallback
            else {
                sDownloadUrl = `data:application/octet-stream;base64,${this._sPreviewBase64}`;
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
        onDownloadPreview: function () {
            if (!this._sPreviewBase64) {
                MessageToast.show(this.i18nModel.getText("Nofileavailablefordownload"));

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
                MessageToast.show(this.i18nModel.getText("Downloadnotsupported"));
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

        /* ==================== REQUEST SUPPORT (MANAGE PROFILE) ==================== */

        /**
         * Resolves the logged-in identity straight from HM_Login (UserID,
         * UserName, Email) so the support payload never depends on values the
         * customer could type. The result is cached for the current visit and
         * falls back to LoginModel when the read call is unavailable.
         */
        _getSupportUserContext: async function () {
            if (this._oSupportUserContext) {
                return this._oSupportUserContext;
            }

            const oProfileModel = this.getView().getModel("profileData");
            const oLoggedInUser = this.getView().getModel("LoginModel")?.getData() || this._oLoggedInUser || {};
            const sUserID = oProfileModel?.getProperty("/UserID") || oLoggedInUser.UserID || oLoggedInUser.EmployeeID || "";

            let oContext = {
                UserID: sUserID,
                UserName: oLoggedInUser.UserName || oLoggedInUser.EmployeeName || "",
                Email: oLoggedInUser.EmailID || ""
            };

            if (sUserID) {
                try {
                    const resp = await this.ajaxReadWithJQuery("HM_Login", {
                        UserID: sUserID
                    });
                    const oRow = Array.isArray(resp?.data) ? resp.data[0] : resp?.data;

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
            const oView = this.getView();

            this.getBusyDialog();
            let oContext;

            try {
                oContext = await this._getSupportUserContext();
            } finally {
                this.closeBusyDialog();
            }

            // RaisedBy / Email are captured from HM_Login and are never editable
            // in this dialog, so only the issue fields are shown to the user.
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

        /**
         * Opens the Request Support dialog in edit mode for the pressed row.
         * TicketID is the primary key and is sent as the update filter.
         */
        onPressSupportRow: async function (oEvent) {
            const oContext = oEvent.getSource().getBindingContext("profileData");
            const oTicket = oContext && oContext.getObject();

            if (!oTicket || !oTicket.TicketID) {
                MessageToast.show(this.i18nModel.getText("TicketIDnotfound"));
                return;
            }

            const sStatus = (oTicket.Status || "").trim().toLowerCase();

            if (sStatus !== "open") {
                MessageToast.show(this.i18nModel.getText("Onlyopensupportrequestscanbeedited"));
                return;
            }

            const oView = this.getView();
            const oUserContext = await this._getSupportUserContext();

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

            // Existing attachments are not re-sent on update; only newly
            // uploaded images replace the photo fields.
            this._resetSupportDialogState();

            // Saved photos live in HM_Supportdata, not in the HM_Support list.
            await this._loadSupportTicketImages(oTicket.TicketID);

            await this._openSupportDialog();
        },

        /**
         * Loads Photo1..Photo3 of a ticket from HM_Supportdata (filtered by the
         * TicketID primary key) and exposes them as preview links in the dialog.
         */
        _loadSupportTicketImages: async function (sTicketID) {
            const oImagesModel = this.getView().getModel("MP_SupportImages");
            if (oImagesModel) {
                oImagesModel.setData([]);
            }

            // Count of photos the ticket arrived with. A lower number in the
            // dialog model means the user removed some of them.
            this._iExistingSupportImageCount = 0;
            this._bSupportImagesLoaded = false;

            if (!sTicketID) return;

            this.getBusyDialog();

            let aImages = [];

            try {
                aImages = await this._fetchSupportTicketImages(sTicketID);

                // The read succeeded: photo slots may now be rewritten safely.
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

        /**
         * Reads the saved photos of a ticket from HM_Supportdata (filtered by
         * the TicketID primary key) and returns them as
         * { key, name, type, content, source } entries.
         */
        _fetchSupportTicketImages: async function (sTicketID) {
            const resp = await this.ajaxReadWithJQuery("HM_Supportdata", {
                TicketID: sTicketID
            });

            const oRecord = Array.isArray(resp?.data) ? resp.data[0] : resp?.data;
            if (!oRecord) {
                return [];
            }

            const aImages = [];
            [1, 2, 3].forEach(function (i) {
                const sContent = oRecord[`Photo${i}`];
                if (!sContent) return;

                aImages.push({
                    key: `Photo${i}`,
                    name: oRecord[`Photo${i}Name`] || `Image ${i}`,
                    type: oRecord[`Photo${i}Type`] || "",
                    content: sContent,
                    source: "existing"
                });
            });

            return aImages;
        },

        /**
         * Opens the support image viewer for a table row: all photos saved on
         * that ticket are shown in a carousel.
         */
        onPressSupportImageView: async function (oEvent) {
            const oTicket = oEvent.getSource().getBindingContext("profileData")?.getObject();

            if (!oTicket || !oTicket.TicketID) {
                MessageToast.show(this.i18nModel.getText("TicketIDnotfound"));
                return;
            }

            this.getBusyDialog();

            let aImages = [];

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

        /**
         * Builds the carousel pages from the ticket photos and opens them in a
         * dialog, mirroring the Support view image viewer.
         */
        _openSupportImageCarousel: function (aImages) {
            const aCarouselPages = aImages.map(function (oImage) {
                // Photos can arrive as plain base64 or as a Buffer object.
                let sBase64 = this._fileToBase64(oImage.content).replace(/\s/g, "");

                if (!sBase64.startsWith("data:image")) {
                    let sType = oImage.type || "";

                    if (!sType.startsWith("image/")) {
                        sType = sBase64.startsWith("/9j") ? "image/jpeg" :
                            (sBase64.startsWith("UklGR") ? "image/webp" : "image/png");
                    }

                    sBase64 = `data:${sType};base64,${sBase64}`;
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

            const oCarousel = new sap.m.Carousel({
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
            const oView = this.getView();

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
            const oImagesModel = this.getView().getModel("MP_SupportImages");

            if (oImagesModel) {
                oImagesModel.setData([]);
            }

            this._bSupportImageProcessing = false;

            ["MPSR_id_IssueName", "MPSR_id_IssueType", "MPSR_id_IssueDescription"].forEach(function (sId) {
                const oControl = this.byId(sId);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState("None");
                }
            }.bind(this));

            const oUploader = this.byId("MPSR_id_FileUploader");
            if (oUploader) {
                oUploader.clear();
            }
        },

        onMPSupportDialogCancel: function () {
            this._resetSupportDialogState();

            const oSupportModel = this.getView().getModel("MP_SupportModel");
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

            const oImagesModel = this.getView().getModel("MP_SupportImages");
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
            const oFiles = oEvent.getParameter("files");
            if (!oFiles || oFiles.length === 0) return;

            // A previous batch is still being compressed: its attachments are not
            // in the list yet, so a second batch would overwrite it.
            if (this._bSupportImageProcessing) {
                MessageToast.show(this.i18nModel.getText("Pleasewaitimagesarestillbeingprocessed"));
                oEvent.getSource().clear();
                return;
            }

            const oView = this.getView();
            const oImagesModel = oView.getModel("MP_SupportImages");

            const aImages = oImagesModel.getData() || [];
            const aExisting = aImages.filter(image => image.source === "existing");
            const aNew = aImages.filter(image => image.source === "new");

            const sTicketID = oView.getModel("MP_SupportModel").getProperty("/TicketID") || "";
            const bIsEdit = !!sTicketID;

            if (bIsEdit) {
                // Edit mode: the photos already saved on the ticket occupy slots,
                // so the limit is the remaining capacity, not the flat maximum.
                const iRemaining = 3 - aExisting.length;

                if (aNew.length + oFiles.length > iRemaining) {
                    MessageToast.show(this.i18nModel.getText("Maximumimagesallowed"));
                    oEvent.getSource().clear();
                    return;
                }
            } else {
                const totalAfterAdd = aNew.length + oFiles.length;
                if (totalAfterAdd > 3) {
                    MessageToast.show(this.i18nModel.getText("canUploadthree"));
                    oEvent.getSource().clear();
                    return;
                }
            }

            for (let i = 0; i < oFiles.length; i++) {
                const oFile = oFiles[i];

                const bDuplicate = aNew.some(image => image.originalFilename === oFile.name);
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

            const sIssueType = oView.getModel("MP_SupportModel").getProperty("/IssueType") || "";
            const sBaseName = sIssueType || "support";

            // Continue the existing numbering so a new file never repeats a name
            // already used by a stored photo of the ticket.
            const iMaxNamedSuffix = aImages.reduce(function (iMax, image) {
                const oMatch = new RegExp(`^${sBaseName} (\\d+)$`).exec(image.name || "");
                return oMatch ? Math.max(iMax, parseInt(oMatch[1], 10)) : iMax;
            }, 0);

            this._bSupportImageProcessing = true;

            // The list keeps the current images and gets one extra "Compressing..."
            // row, so the placeholder is visible while the files are processed.
            oImagesModel.setData(aImages.concat([{
                key: "processing",
                name: "Compressing...",
                source: "processing"
            }]));

            // Let the placeholder actually paint before the compression work
            // starts, otherwise the frame is only flushed after processing ends.
            await this._yieldForRender();

            try {
                const aAdded = [];

                for (let i = 0; i < oFiles.length; i++) {
                    const oFile = oFiles[i];

                    let processedFile = oFile;
                    const MAX_SIZE_KB = 400;
                    const iMaxSizeBytes = MAX_SIZE_KB * 1024;
                    const isImage = oFile.type === "image/jpeg" || oFile.type === "image/jpg" || oFile.type === "image/png";

                    if (oFile.size > iMaxSizeBytes && isImage) {
                        if (typeof imageCompression === "undefined") {
                            throw new Error("Compression library missing");
                        }
                        const options = {
                            maxSizeMB: (MAX_SIZE_KB - 10) / 1024,
                            maxWidthOrHeight: 1920,
                            useWebWorker: true,
                            initialQuality: 0.95
                        };
                        processedFile = await imageCompression(oFile, options);

                        if (processedFile.size > iMaxSizeBytes) {
                            throw new Error(oFile.name + " could not be compressed below 400 KB.");
                        }
                    }

                    const base64 = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result.split(",")[1]);
                        reader.onerror = reject;
                        reader.readAsDataURL(processedFile);
                    });

                    const sFileName = `${sBaseName} ${iMaxNamedSuffix + i + 1}`;

                    aAdded.push({
                        key: sFileName,
                        name: sFileName,
                        type: processedFile.type || oFile.type,
                        content: base64,
                        source: "new",
                        originalFilename: oFile.name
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

        /**
         * Resolves after the browser has had a chance to paint, so UI updates
         * made just before an async operation become visible.
         */
        _yieldForRender: function () {
            return new Promise(function (resolve) {
                window.requestAnimationFrame(function () {
                    window.requestAnimationFrame(function () {
                        resolve();
                    });
                });
            });
        },

        /**
         * Previews any image of the dialog, whether it was already stored on the
         * ticket or freshly picked in this session.
         */
        onMPSupportImagePress: function (oEvent) {
            const oCtx = oEvent.getSource().getBindingContext("MP_SupportImages");
            const oImage = oCtx && oCtx.getObject();

            if (!oImage || !oImage.content) {
                MessageToast.show(this.i18nModel.getText("Imagenotavailableforpreview"));
                return;
            }

            this._previewSupportImage(oImage.content, oImage.type, oImage.name);
        },

        /**
         * Removes an image from the dialog. Stored photos and newly picked files
         * live in the same list; the remaining ones are re-packed into
         * Photo1..Photo3 on submit, so slots never keep a gap.
         */
        onMPSupportImageRemove: function (oEvent) {
            const oCtx = oEvent.getSource().getBindingContext("MP_SupportImages");
            const sKey = oCtx && oCtx.getProperty("key");
            if (!sKey) return;

            const oImagesModel = this.getView().getModel("MP_SupportImages");
            const aImages = (oImagesModel.getData() || []).filter(image => image.key !== sKey);

            oImagesModel.setData(aImages);
            MessageToast.show(this.i18nModel.getText("ImageremovedSavetherequesttoapplythechange"));
        },

        /**
         * Shared image previewer, reusing the same DocumentPreview fragment as
         * the member document dialog.
         */
        _previewSupportImage: async function (oContent, sMimeType, sFileName) {
            const sBase64 = this._normalizeSupportBase64(oContent);

            if (!sBase64) {
                MessageToast.show(this.i18nModel.getText("Imagenotavailableforpreview"));
                return;
            }

            let sType = sMimeType || "";

            if (sBase64.startsWith("iVB")) {
                sType = "image/png";
            } else if (sBase64.startsWith("/9j")) {
                sType = "image/jpeg";
            } else if (sBase64.startsWith("UklGR")) {
                sType = "image/webp";
            }

            if (!sType.startsWith("image/")) {
                sType = "image/png";
            }

            this._sPreviewFileName = sFileName || "Image Preview";
            this._sPreviewMimeType = sType;
            this._sPreviewBase64 = sBase64;

            if (this._oPreviewDialog) {
                this._oPreviewDialog.destroy();
                this._oPreviewDialog = null;
            }

            this._oPreviewDialog = await Fragment.load({
                id: this.getView().getId(),
                name: "sap.ui.com.project1.fragment.DocumentPreview",
                controller: this
            });

            this.getView().addDependent(this._oPreviewDialog);

            const sViewId = this.getView().getId();
            const oDialog = sap.ui.core.Fragment.byId(sViewId, "previewDialog");
            const oImage = sap.ui.core.Fragment.byId(sViewId, "previewImage");
            const oHtml = sap.ui.core.Fragment.byId(sViewId, "previewHtml");

            oDialog.setTitle(this._sPreviewFileName);

            oImage.setVisible(false);
            oImage.setSrc("");
            oHtml.setVisible(false);
            oHtml.setContent("");

            if (this._pdfBlobUrl) {
                URL.revokeObjectURL(this._pdfBlobUrl);
                this._pdfBlobUrl = null;
            }

            const sSrc = `data:${sType};base64,${sBase64}`;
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

                oDialog.setContentWidth(finalWidth + "px");
                oDialog.setContentHeight(finalHeight + "px");

                oImage.setSrc(sSrc);
                oImage.setVisible(true);

                oDialog.open();
            };

            oImg.onerror = function () {
                MessageToast.show(this.i18nModel.getText("previewimage"));
            };

            oImg.src = sSrc;
        },

        /**
         * Normalizes backend photo values (raw base64, Buffer objects or
         * double-encoded strings) into plain base64.
         */
        _normalizeSupportBase64: function (oValue) {
            if (!oValue) return "";

            let sBase64 = this._fileToBase64(oValue).replace(/\s/g, "");

            for (let i = 0; i < 5; i++) {
                if (sBase64.startsWith("iVB") || sBase64.startsWith("/9j") || sBase64.startsWith("UklGR")) {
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

        /**
         * Drops empty photo slots from an update payload so the stored images
         * of those slots are not overwritten with blanks.
         */
        _removeEmptySupportPhotoSlots: function (oData) {
            [1, 2, 3].forEach(function (i) {
                if (!oData[`Photo${i}`]) {
                    delete oData[`Photo${i}`];
                    delete oData[`Photo${i}Name`];
                    delete oData[`Photo${i}Type`];
                }
            });

            return oData;
        },

        onMPSupportSubmit: async function () {
            const oView = this.getView();
            const oSupportModel = oView.getModel("MP_SupportModel").getData();
            const sTicketID = oSupportModel.TicketID || "";
            const bIsEdit = !!sTicketID;

            const isMandatoryValid = (
                utils._LCvalidateMandatoryField(this.byId("MPSR_id_IssueName"), "ID") &&
                utils._LCstrictValidationComboBox(this.byId("MPSR_id_IssueType"), "ID") &&
                utils._LCvalidateMandatoryField(this.byId("MPSR_id_IssueDescription"), "ID")
            );

            if (!isMandatoryValid) {
                MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                return;
            }

            // One list holds the stored photos and the new uploads; the order in
            // the dialog is the order that fills Photo1..Photo3 on save.
            const aListData = oView.getModel("MP_SupportImages").getData() || [];

            if (aListData.some(image => image.source === "processing")) {
                MessageToast.show(this.i18nModel.getText("Pleasewaitimagesarestillbeingprocessed"));
                return;
            }

            const aImages = aListData.filter(image => image.source !== "processing");
            const aExisting = aImages.filter(image => image.source === "existing");
            const aNew = aImages.filter(image => image.source === "new");

            const aSlots = aImages.slice(0, 3).map(image => ({
                content: image.source === "existing" ? this._fileToBase64(image.content) : image.content,
                name: image.name,
                type: image.type
            }));

            let photoPayload = {
                Photo1: "",
                Photo1Name: "",
                Photo1Type: "",
                Photo2: "",
                Photo2Name: "",
                Photo2Type: "",
                Photo3: "",
                Photo3Name: "",
                Photo3Type: ""
            };

            aSlots.forEach((oSlot, index) => {
                const i = index + 1;
                photoPayload[`Photo${i}`] = oSlot.content || "";
                photoPayload[`Photo${i}Name`] = oSlot.name || "";
                photoPayload[`Photo${i}Type`] = oSlot.type || "";
            });

            // Identity always comes from HM_Login, never from the dialog.
            const oContext = await this._getSupportUserContext();
            const todayDate = new Date().toISOString().split("T")[0];

            const data = {
                IssueName: oSupportModel.IssueName,
                IssueType: oSupportModel.IssueType,
                IssueDescription: oSupportModel.IssueDescription,
                RaisedBy: oContext.UserName || oSupportModel.RaisedBy,
                Email: oContext.Email || oSupportModel.Email,
                UserID: oContext.UserID || oSupportModel.UserID,
                CreatedDate: todayDate,
                Status: "Open",
                ...photoPayload
            };

            this.getBusyDialog();

            try {
                if (bIsEdit) {
                    // TicketID is the primary key: it travels in the payload and
                    // drives the update filter. CreatedDate/Status are owned by
                    // the backend.
                    const oEditData = { ...data };
                    oEditData.TicketID = sTicketID;
                    delete oEditData.CreatedDate;
                    delete oEditData.Status;

                    if (!this._bSupportImagesLoaded) {
                        // Photo state unknown (the HM_Supportdata read failed), so
                        // only the freshly uploaded images may be sent.
                        this._removeEmptySupportPhotoSlots(oEditData);
                    } else {
                        const bImagesChanged = aNew.length > 0 ||
                            aExisting.length !== (this._iExistingSupportImageCount || 0);

                        if (!bImagesChanged) {
                            // Nothing touched: leave the stored photos untouched.
                            [1, 2, 3].forEach(function (i) {
                                delete oEditData[`Photo${i}`];
                                delete oEditData[`Photo${i}Name`];
                                delete oEditData[`Photo${i}Type`];
                            });
                        }
                        // When images did change, the re-packed Photo1..Photo3
                        // slots above already replace the stored set, so a
                        // removed photo leaves no gap.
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
                        data: data
                    });

                    MessageToast.show(this.i18nModel.getText("Supportrequestsubmittedsuccessfully"));
                }

                this.onMPSupportDialogCancel();

                // A newly created ticket opens the Raised Support tab so the
                // user immediately sees what was just submitted.
                if (!bIsEdit) {
                    this._openRaisedSupportTab();
                }

                // Keep the Raised Support table (and its tab count) in sync.
                await this._loadSupportTickets(true);
            } catch (err) {
                console.error("Error saving support request", err);
                MessageToast.show(err?.message || err?.responseText ||
                    (bIsEdit ? this.getView().getModel("i18n").getResourceBundle().getText("errorWhileUpdating") : this.getView().getModel("i18n").getResourceBundle().getText("errorWhileSubmitting")));
            } finally {
                this.closeBusyDialog();
            }
        },

        /**
         * Switches the profile tabs to Raised Support. Setting the tab key
         * programmatically does not fire IconTabHeader's select event, so the
         * table is refreshed separately by the caller.
         */
        _openRaisedSupportTab: function () {
            const oProfileModel = this.getView().getModel("profileData");

            if (oProfileModel) {
                oProfileModel.setProperty("/selectedTab", "Raised Support");
            }

            const oTabBar = this.byId("id_tabBar1");
            if (oTabBar) {
                oTabBar.setSelectedKey("Raised Support");
            }
        },

        /**
         * Reads HM_Support for the logged-in Email (captured from HM_Login)
         * and binds every ticket of the current user to the Raised Support tab.
         */
        _loadSupportTickets: async function (bSilent) {
            const oProfileModel = this.getView().getModel("profileData");
            if (!oProfileModel) return;

            const oContext = await this._getSupportUserContext();
            const sEmail = oContext.Email || "";

            if (!sEmail) {
                if (!bSilent) {
                    MessageToast.show(this.i18nModel.getText("Emailnotfound"));
                }
                return;
            }

            try {
                if (!bSilent) this.getBusyDialog();

                const resp = await this.ajaxReadWithJQuery("HM_Support", {
                    Email: sEmail
                });

                const aRaw = Array.isArray(resp?.data) ? resp.data :
                    (resp?.data ? [resp.data] :
                        (Array.isArray(resp?.SupportData) ? resp.SupportData : []));

                const aTickets = aRaw.map(ticket => ({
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
                }));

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


    });
});
