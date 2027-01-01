sap.ui.define([
    "./BaseController", //call base controller
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
     "../utils/validation",
    "../model/formatter",
], function (BaseController, JSONModel, MessageToast, MessageBox, utils, Formatter) {
    "use strict";
    return BaseController.extend("sap.ui.com.project1.controller.TilePage", {
        Formatter: Formatter,
        onInit: function () {
            this.getView().addStyleClass("blur-background");
            this._initGuideStateModel();
            this._initFooterLanguageModel();
            this._initMobileLanguagePicker();
            
            this.getOwnerComponent().getRouter().getRoute("TilePage").attachMatched(this._onRouteMatched, this);
        },

        _initMobileLanguagePicker: function () {
            if (!sap.ui.Device.system.phone) {
                return;
            }

            var oLanguageCombo = this.byId("idLanguageBtn");

            if (!oLanguageCombo || oLanguageCombo._bTpftMobilePickerBound) {
                return;
            }

            oLanguageCombo._bTpftMobilePickerBound = true;

            oLanguageCombo.addEventDelegate({
                onAfterRendering: function () {
                    this._preventMobileLanguageKeyboard(oLanguageCombo);
                }.bind(this),
                ontap: function () {
                    this._openMobileLanguagePopover(oLanguageCombo);
                }.bind(this)
            });

            oLanguageCombo.open = function () {
                this._openMobileLanguagePopover(oLanguageCombo);
                return oLanguageCombo;
            }.bind(this);

            this._preventMobileLanguageKeyboard(oLanguageCombo);
        },

        _preventMobileLanguageKeyboard: function (oLanguageCombo) {
            var oInput = oLanguageCombo.getFocusDomRef && oLanguageCombo.getFocusDomRef();

            if (!oInput) {
                return;
            }

            oInput.setAttribute("inputmode", "none");
            oInput.readOnly = true;
        },

        _openMobileLanguagePopover: function (oLanguageCombo) {
            if (!this._oMobileLanguagePopover) {
                var aLanguages = [
                    { key: "en", title: "English" },
                    { key: "kn", title: "ಕನ್ನಡ" },
                    { key: "hi", title: "हिन्दी" }
                ];

                this._oMobileLanguagePopover = new sap.m.Popover({
                    showHeader: false,
                    placement: sap.m.PlacementType.Top,
                    horizontalScrolling: false,
                    content: new sap.m.List({
                        showSeparators: "None",
                        mode: "None",
                        items: aLanguages.map(function (oLanguage) {
                            var oItem = new sap.m.StandardListItem({
                                title: oLanguage.title,
                                type: "Active",
                                press: this.onMobileLanguageSelect.bind(this)
                            });

                            oItem.addCustomData(new sap.ui.core.CustomData({
                                key: "locale",
                                value: oLanguage.key
                            }));

                            return oItem;
                        }, this)
                    })
                }).addStyleClass("tpftLangPopover");

                this.getView().addDependent(this._oMobileLanguagePopover);
            }

            if (this._oMobileLanguagePopover.isOpen()) {
                return;
            }

            this._oMobileLanguagePopover.openBy(oLanguageCombo);
        },

        onMobileLanguageSelect: function (oEvent) {
            var aCustomData = oEvent.getSource().getCustomData() || [];
            var sLocale = "";

            aCustomData.forEach(function (oData) {
                if (oData.getKey() === "locale") {
                    sLocale = oData.getValue();
                }
            });

            if (this._oMobileLanguagePopover) {
                this._oMobileLanguagePopover.close();
            }

            this._applyTileFooterLanguage(sLocale);
        },

        onAfterRendering: function () {
            this._initMobileLanguagePicker();
        },

        _initFooterLanguageModel: function () {
            var sLocale = localStorage.getItem("selectedLanguage") || "en";
            if (["en", "kn", "hi"].indexOf(sLocale) === -1) {
                sLocale = "en";
            }
            this.getView().setModel(new JSONModel({
                key: sLocale
            }), "langageModel");
        },

        _initGuideStateModel: function () {
            if (!this.getView().getModel("tilePageView")) {
                this.getView().setModel(new JSONModel({
                    isStepsGuideVisible: true
                }), "tilePageView");
            }
            this._bStartingTileGuide = false;
        },

        _setStepsGuideButtonVisible: function (bVisible) {
            var oModel = this.getView().getModel("tilePageView");
            if (oModel) {
                oModel.setProperty("/isStepsGuideVisible", bVisible);
            }
        },

        _handleRoleGuideAfterClose: function () {
            if (this._bStartingTileGuide) {
                this._bStartingTileGuide = false;
                return;
            }
            this._setStepsGuideButtonVisible(true);
        },

        _onRouteMatched: async function () {
            this.getView().addStyleClass("blur-background");
            var LoginFUnction = await this.commonLoginFunction("TilePage");
            if (!LoginFUnction) return;
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
              this.LoginModel=this.getView().getModel("LoginModel");
              this.getBusyDialog()

               await this.AppVisibilityReadCall();

              if (this.LoginModel.getProperty("/Role")==="Admin" || this.LoginModel.getProperty("/Role")==="Front Office Employee"
                 || this.LoginModel.getProperty("/Role")==="Branch Manager"){
                   await this.SubscriptionReadCall();
                      }
           await this.closeBusyDialog();

            this.getView().removeStyleClass("blur-background");
             this.getView().setModel(
                new JSONModel({
                    tokens: []
                }),
                "tokenModel"
            );
             const oUploaderData = new JSONModel({
                attachments: []
            });
            this.getView().setModel(oUploaderData, "UploaderData");
             var model = new JSONModel({
                AppName: "",
                BugDescription: "",
                RaisedBy: "",
                Email: ""
            });
            this.getView().setModel(model, "RaiseBugModel")
        },
          _featureToTileMap: {
            "Manage Branch": "Manage Branch",
            "Manage Bed Template": "Manage Bed Template",
            "Manage Room": "Manage Room",
            "Manage Facilities": "Manage Facilities",
            "Manage Amenities": "Manage Amenities",
            "Manage Coupon": "Manage Coupon",
            "Manage Staff": "Manage Staff",
            "Manage Booking": "ManageCustomer",          // used for id3roomTile "Inbox/assign rooms"
            "Generate invoice": "ManageInvoice",
            "Deposite Details": "ManageSecurityDeposit",
            "Payment History": "ManagePaymentHistory",
            "Damage Details": "ManageDamage",
            "Complain Details": "ManageComplainTracking",
            "Customer review": "ManageCustomerReview",
            "Booking Dashboard": "ManageBookingDashboard",
            "Payment Dashboard": "ManagePaymentDashboard",
            "Complain Dashboard": "ManageComplaintDashboard",
            "Damage Dashboard": "DamageDashboard",
            "RoomBooking":"RoomBooking",
            "AddtionalInvoice":"AddtionalInvoice",
            "RaiseBug":"RaiseBug"
        },

        // Converts "Basic Package" -> "Basic", "Silver Package" -> "Silver", etc.
        _normalizePackageTier: function (sPackageName) {
            if (!sPackageName) return "";
            return sPackageName.replace(/\s*Package\s*$/i, "").trim();
        },

        SubscriptionReadCall: async function () {
            try {
                let filter
                if(this.LoginModel.getProperty("/Role")==="Admin"){
                filter = { UserID: this.LoginModel.getProperty("/UserID") };
                    
                }else{
                filter = { UserID: this.LoginModel.getProperty("/Type") };

                }
                const oData = await this.ajaxReadWithJQuery("Subscription", filter);
                let aData = oData?.data || [];
                
                let oToday = new Date();
                oToday.setHours(0, 0, 0, 0);

                // FIND THE ACTIVE, NON-EXPIRED SUBSCRIPTION ROW (not just a boolean)
                let oActiveSub = aData.find(function (oItem) {
                    let oEndDate = new Date(oItem.EndDate);
                    oEndDate.setHours(0, 0, 0, 0);
                    return oItem.SubscriptionStatus === "Active" && oEndDate >= oToday;
                });


                if (!oActiveSub) {
                    sap.m.MessageBox.information(
                        "Your subscription is currently inactive. Please choose a subscription plan to continue enjoying our services.",
                        {
                            title: "Subscription Required",
                            actions: ["Subscribe", "Logout"],
                            styleClass:"myUnifiedBtn",
                            onClose: function (sAction) {
                                if (sAction === "Subscribe") {
                                    this.getOwnerComponent().getRouter().navTo("RouteSubscription",{sPath:"ApplySunscription",from:"Tilepage"});
                                } else {
                                    this.CommonLogoutFunction();
                                    this.getOwnerComponent().getRouter().navTo("RouteHostel");
                                }
                            }.bind(this)
                        });
                    return;
                }

                // NEW: RESOLVE THE PACKAGE NAME FOR THIS SUBSCRIPTION
                const oPackageData = await this.ajaxReadWithJQuery("Package", { PackageID: oActiveSub.PackageID });
                let aPackage = oPackageData?.data || [];
                if (!aPackage.length) {
                    sap.m.MessageToast.show("Package details not found for your subscription.");
                    return;
                }
                let sPackageName = aPackage[0].PreferredPackage; // expected: "Basic" | "Silver" | "Gold" | "Platinum"
                let sPackageTier = this._normalizePackageTier(sPackageName);
                // NEW: FETCH FEATURE FLAGS AND BUILD TILE VISIBILITY MODEL
                await this.buildTileVisibility(sPackageTier);

            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText);
            } 
        },

        buildTileVisibility: async function (sPackageTier) {
            try {
                const oFeatureData = await this.ajaxReadWithJQuery("Package_Feature_Comparison", {});
                let aFeatures = oFeatureData?.data || [];

                let aValidTiers = ["Package1", "Package2", "Package3", "Package4", "Package5", "Package6", "Package7", "Package8", "Package9", "Package10"];
                if (aValidTiers.indexOf(sPackageTier) === -1) {
                    sap.m.MessageToast.show("Unknown package tier: " + sPackageTier);
                    return;
                }

                // READ role flags from the model AppVisibilityReadCall already set (unchanged logic)
                let oRoleModel = this.getOwnerComponent().getModel("TileVisibility");
                let oRoleFlags = oRoleModel ? oRoleModel.getData() : {};

                let oFinal = Object.assign({}, oRoleFlags);

                aFeatures.forEach(function (oFeature) {
               let sTileKey = this._featureToTileMap[oFeature.Application];
if (!sTileKey) return;

let sNewTileKey = sTileKey.replaceAll(" ", "");

let bPackageAllowed = oFeature[sPackageTier] === 1;
let bRoleAllowed = oRoleFlags[sNewTileKey] === 1;

oFinal[sNewTileKey] = (bPackageAllowed && bRoleAllowed) ? 1 : 0;
                }.bind(this));

                let oTileModel = new JSONModel(oFinal);
                this.getOwnerComponent().setModel(oTileModel, "TileVisibility");

            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText);
            }
        },

        AppVisibilityReadCall: async function () {
            try {
                const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
                let filter = { Role: oLoginModel.getProperty("/Role") }
                const oData = await this.ajaxReadWithJQuery("HM_AppVisibility", filter);
                var oModel = new JSONModel(oData.data[0]);
                this.getOwnerComponent().setModel(oModel, "TileVisibility");
            } catch (err) {
                MessageToast.show(err.message || err.responseText);
            } 
        },

        onMyBookingsPress: function () {
            this.getOwnerComponent().getRouter().navTo("RouteMyBookings");
        },

        TileV_onpressMyProfile: function () {
            this.onMyBookingsPress();
        },

        TileV_onpressInbox: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteAdmin",{
                sPath:"TilePage"
            });
        },

        Tile_onLogPress: function () {
            this.CommonLogoutFunction();
        },

        TileV_onpressroomdetails: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteRoomDetails");
        },

        TileV_onpressbeddetails: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteBedDetails",{
                sPath:"Tile Page"
            });
        },

        TileV_onpressextrafacilities: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteFacilitis", { 
                value: "Facilities",
                sPath: "TilePage"
               });
        },

        TileV_onpressBedImages: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteRoomImages");
        },
         TileV_onpressInvoice: function () {
            var oRouter = this.getOwnerComponent().getRouter();
               oRouter.navTo("Routecustominvoice",{
                sPath:"TilePage"
            });
        },

        TileV_onpressfacilities: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteFacilitiesDetails");
        },

        TileV_onpressmaintaindata: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteMaintainData");
        },

        TileV_onpressBranchdata: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteBranchData");
        },

        TileV_onpresshostelfeatures: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteHostelFeatures");
        },

        TileV_onpressManageInvoice: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteManageInvoice",{
                sPath:"TilePage"
            });
        },

        TileV_onpressCouponDetails: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteCouponDetails");
        },

        TileV_onpressManageStaff: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteManageStaff");
        },

        TileV_onpressManageVendor: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteManageVendor",{
                sPath:"TilePage"
            });
        },

        TileV_onpressPayment: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RoutePayment");
        },

        TileV_onpressDeposit: function () {
            var oRouter = this.getOwnerComponent().getRouter();
             oRouter.navTo("RouteDeposit", {
        from: "Tile",
        BookingID:"TilePage"   
    });
        },

        TileV_onpressdashboard: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteDashboard",{
                from:"Tilepage"
            });
        },

        TileV_onpresshosteldashboard: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteHostelDashboard",{
                from: "TilePage"
            });
        },

        TileV_onpresscustomerreview: function () {
            var oComponent = this.getOwnerComponent();
            var oSelectedBedType = oComponent.getModel("SelectedBedType");

            if (!oSelectedBedType) {
                oSelectedBedType = new JSONModel({});
                oComponent.setModel(oSelectedBedType, "SelectedBedType");
            }

            oSelectedBedType.setData({
                fromRoute: "TilePage"
            });

            var oRouter = oComponent.getRouter();
            oRouter.navTo("RouteCustomerReview");
        },

        TileV_onpresscomplaintdashboard: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteComplainDashboard", {
                sPath: "Dashboard"
            });
        },
        TileV_onpressComplaintdetails: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteComplaintDetails",{sPath:"TilePage"});
        },

        TileV_onpressdamage: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteDamage",{
                sPath:"TilePage"
            });
        },

        TileV_onpressdamagedashboard: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteDamageDashboard",{
                from:"TilePage"
            });
        },
          TileV_onpressSupportVendor: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteSupportDetails");
        },
          TileV_onpressBugRaiseVendor: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteBugDetails");
        },
          TileV_onpressManageAds: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteManageAds");
        },

        // onStartGuide: function () {
        //     if (!this._oGuideDialog) {
        //         this._oGuideDialog = new sap.m.Dialog({
        //             title: "Steps to Know",
        //             contentWidth: "60vw",
        //             contentHeight: "36.8vw",
        //             resizable: true,
        //             draggable: true,
        //             verticalScrolling: false,
        //             horizontalScrolling: false,
        //             content: [
        //                 new sap.m.Image({
        //                     src: "image/Guide.jpg",
        //                     width: "100%",
        //                     height: "100%",
        //                     decorative: false,
        //                     densityAware: false
        //                 }).addStyleClass("PG-fitImage") 
        //             ],
        //             endButton: new sap.m.Button({
        //                 text: "Close",
        //                 press: function () {
        //                     this._oGuideDialog.close();
        //                 }.bind(this)
        //             }).addStyleClass("myUnifiedBtn")
        //         }).addStyleClass("barheader PG-noPaddingDialog"); 
        //         this.getView().addDependent(this._oGuideDialog);
        //     }
        //     this._oGuideDialog.open();
        // },

        Tile_onHomePress: function () {
            var oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteHostel");
        },

        // ─── ROLE ACCESS CONFIG ────────────────────────────────────────────────────
        // Maps each role to its guide metadata
        _getRoleGuideConfig: function (sRole) {
            var oBundle = this.getView().getModel("i18n").getResourceBundle();
            var oRoleMap = {
                "SuperAdmin": {
                    roleLabel: oBundle.getText("roleGuideSuperAdmin"),
                    accessLevel: oBundle.getText("roleGuideFullAccess"),
                    accessState: "Success",
                    accessIcon: "sap-icon://shield",
                    summary: oBundle.getText("roleGuideSuperAdminSummary"),
                    accessItems: [
                        {
                            icon: "sap-icon://building",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideInfrastructure"),
                            detail: oBundle.getText("roleGuideInfrastructureDetail")
                        },
                        {
                            icon: "sap-icon://customer",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideOperations"),
                            detail: oBundle.getText("roleGuideOperationsDetail")
                        },
                        {
                            icon: "sap-icon://group",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideUserManagement"),
                            detail: oBundle.getText("roleGuideUserManagementDetail")
                        },
                        {
                            icon: "sap-icon://feedback",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideFeedbackIssues"),
                            detail: oBundle.getText("roleGuideFeedbackIssuesDetail")
                        },
                        {
                            icon: "sap-icon://business-objects-experience",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideAnalytics"),
                            detail: oBundle.getText("roleGuideAnalyticsDetail")
                        }
                    ]
                },
                "Admin": {
                    roleLabel: oBundle.getText("roleGuideBranchAdmin"),
                    accessLevel: oBundle.getText("roleGuideBranchWideAccess"),
                    accessState: "Success",
                    accessIcon: "sap-icon://building",
                    summary: oBundle.getText("roleGuideAdminSummary"),
                    accessItems: [
                        {
                            icon: "sap-icon://building",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideInfrastructure"),
                            detail: oBundle.getText("roleGuideInfrastructureDetail")
                        },
                        {
                            icon: "sap-icon://customer",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideOperations"),
                            detail: oBundle.getText("roleGuideOperationsDetail")
                        },
                        {
                            icon: "sap-icon://group",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideUserManagement"),
                            detail: oBundle.getText("roleGuideStaffSupportDetail")
                        },
                        {
                            icon: "sap-icon://feedback",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideFeedbackIssues"),
                            detail: oBundle.getText("roleGuideFeedbackIssuesDetail")
                        },
                        {
                            icon: "sap-icon://business-objects-experience",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideAnalytics"),
                            detail: oBundle.getText("roleGuideAnalyticsDetail")
                        }
                    ]
                },
                "Branch Manager": {
                    roleLabel: oBundle.getText("roleGuideBranchManager"),
                    accessLevel: oBundle.getText("roleGuideBranchScopedAccess"),
                    accessState: "Success",
                    accessIcon: "sap-icon://manager",
                    summary: oBundle.getText("roleGuideBranchManagerSummary"),
                    accessItems: [
                        {
                            icon: "sap-icon://building",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideInfrastructure"),
                            detail: oBundle.getText("roleGuideBranchInfrastructureDetail")
                        },
                        {
                            icon: "sap-icon://customer",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideOperations"),
                            detail: oBundle.getText("roleGuideOperationsDetail")
                        },
                        {
                            icon: "sap-icon://group",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideUserManagement"),
                            detail: oBundle.getText("roleGuideStaffSupportDetail")
                        },
                        {
                            icon: "sap-icon://feedback",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideFeedbackIssues"),
                            detail: oBundle.getText("roleGuideFeedbackIssuesDetail")
                        },
                        {
                            icon: "sap-icon://business-objects-experience",
                            color: "#008b96",
                            label: oBundle.getText("roleGuideAnalytics"),
                            detail: oBundle.getText("roleGuideAnalyticsDetail")
                        }
                    ]
                },
                "Front Office Employee": {
                    roleLabel: oBundle.getText("roleGuideFrontOfficeEmployee"),
                    accessLevel: oBundle.getText("roleGuideMixedAccess"),
                    accessState: "Success",
                    accessIcon: "sap-icon://retail-store",


                    summary: oBundle.getText("roleGuideFrontOfficeSummary"),
                    accessItems: [
                        { icon: "sap-icon://customer", color: "#008b96", label: oBundle.getText("roleGuideCustomersInvoices"), detail: oBundle.getText("roleGuideCustomersInvoicesDetail") },
                        { icon: "sap-icon://display", color: "#e9730c", label: oBundle.getText("roleGuideConfigDataView"), detail: oBundle.getText("roleGuideConfigDataViewDetail") },

                    ]
                },
                "Housekeeping": {
                    roleLabel: oBundle.getText("roleGuideHousekeeping"),
                    accessLevel: oBundle.getText("roleGuideLimitedAccess"),
                    accessState: "Success",
                    accessIcon: "sap-icon://customer-view",
                    summary: oBundle.getText("roleGuideHousekeepingSummary"),
                    accessItems: [
                        { icon: "sap-icon://customer-view", color: "#008b96", label: oBundle.getText("roleGuideComplaintDetailsView"), detail: oBundle.getText("roleGuideComplaintDetailsViewDetail") },
                        { icon: "sap-icon://alert", color: "#008b96", label: oBundle.getText("roleGuideComplaintDashboardView"), detail: oBundle.getText("roleGuideComplaintDashboardViewDetail") },
                    ]
                },
                "ManageVendor": {
                    roleLabel: oBundle.getText("roleGuideVendorManager"),
                    accessLevel: oBundle.getText("roleGuideVendorOnlyAccess"),
                    accessState: "Success",
                    accessIcon: "sap-icon://supplier",
                    summary: oBundle.getText("roleGuideVendorManagerSummary"),
                    accessItems: [
                        { icon: "sap-icon://supplier", color: "#008b96", label: oBundle.getText("roleGuideVendorManagement"), detail: oBundle.getText("roleGuideVendorManagementDetail") },
                        { icon: "sap-icon://customer", color: "#008b96", label: oBundle.getText("roleGuideCustomerSupport"), detail: oBundle.getText("roleGuideCustomerSupportDetail") },
               
                    ]
                }
            };

            return oRoleMap[sRole] || {
                roleLabel: sRole === "DevEmployee" ? oBundle.getText("roleGuideDevEmployee") :
                    (sRole || oBundle.getText("roleGuideUser")),
                accessLevel: oBundle.getText("roleGuideCustomAccess"),
                accessState: "None",
                accessIcon: "sap-icon://person-placeholder",
                summary: oBundle.getText("roleGuideCustomSummary"),
                accessItems: [
                    { icon: "sap-icon://information", color: "#008b96", label: oBundle.getText("roleGuideContactAdmin"), detail: oBundle.getText("roleGuideContactAdminDetail") }
                ]
            };
        },

        // ─── STEP 1: Show the role overview popover ────────────────────────────────
        onStartGuide: function () {
            var oView = this.getView();
            var oComponent = this.getOwnerComponent();
            var oVisibilityModel = oComponent.getModel("TileVisibility");
            var oLoginModel = oComponent.getModel("LoginModel");

            if (!oVisibilityModel || !oVisibilityModel.getData()) {
                sap.m.MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("waitCheckingPermissions"));
                return;
            }

            var sRole = oLoginModel ? oLoginModel.getProperty("/Role") : "";
            var oConfig = this._getRoleGuideConfig(sRole);
            this._setStepsGuideButtonVisible(false);
            this._bStartingTileGuide = false;

            if (!this._oRoleGuideModel) {
                this._oRoleGuideModel = new sap.ui.model.json.JSONModel();
                oComponent.setModel(this._oRoleGuideModel, "roleGuideModel");
            }
            this._oRoleGuideModel.setData(oConfig);

            // Pre-build tile steps so they're ready when tour starts
            this._buildTileSteps();

            var that = this;
            if (!this._oRoleGuideDialog) {
                this.loadFragment({
                    name: "sap.ui.com.project1.fragment.RoleGuidePopover"  // keep same file name
                }).then(function (oDialog) {
                    that._oRoleGuideDialog = oDialog;
                    oDialog.setModel(that._oRoleGuideModel, "roleGuideModel");
                    oDialog.attachAfterClose(that._handleRoleGuideAfterClose, that);
                    oView.addDependent(oDialog);
                    oDialog.open();
                });
            } else {
                this._oRoleGuideDialog.setModel(this._oRoleGuideModel, "roleGuideModel");
                this._oRoleGuideDialog.open();
            }
        },

        // ─── STEP 1 helpers ────────────────────────────────────────────────────────
        onBeforeRolePopoverClose: function (oEvent) {
            // Allow it to close freely (unlike the tour popover, this one can be dismissed)
        },

        onSkipRoleGuide: function () {
            if (this._oRoleGuideDialog && this._oRoleGuideDialog.isOpen()) {
                this._oRoleGuideDialog.close();
            } else {
                this._setStepsGuideButtonVisible(true);
            }
        },

        // ─── STEP 2: "Start Tour" pressed — close role popover, begin tile tour ───
        onStartTileGuide: function () {
            var that = this;
            this._bStartingTileGuide = true;
            if (this._oRoleGuideDialog && this._oRoleGuideDialog.isOpen()) {
                this._oRoleGuideDialog.attachEventOnce("afterClose", function () {
                    that._launchTileSteps();
                });
                this._oRoleGuideDialog.close();
            } else {
                this._launchTileSteps();
            }
        },

        _buildTileSteps: function () {
            var oView = this.getView();
            var oComponent = this.getOwnerComponent();
            var oI18nModel = oView.getModel("i18n");
            var oLoginModel = oComponent.getModel("LoginModel");
            var oBundle = oI18nModel ? oI18nModel.getResourceBundle() : null;
            var sRole = oLoginModel ? oLoginModel.getProperty("/Role") : "";

            // ── Master tile config ─────────────────────────────────────────────────
            // descKey      = default full-access i18n key
            // descKey_view = read-only variant key (used when role has view-only access)
            // viewOnlyRoles = roles that get the _view variant for this tile
            var aTileConfig = [
                // ── Header ───────────────────────────────────────────────────────
                {
                    id: "idWelcomeUser",
                    headerKey: "tour_title_welcome",
                    descKey: "tour_desc_welcome"
                },
                {
                    id: "idLogBtn",
                    headerKey: "logoutTooltip",
                    descKey: "tour_desc_logout"
                },
                // ── Category 1: Vendor Registration ────────────────────────────
                {
                    id: "id6roomTile",
                    headerKey: "manageVendors",
                    descKey: "tour_desc_vendor"
                },
                {
                    id: "managePackagesTile",
                    headerKey: "managePackages",
                    descKey: "tour_desc_packages"
                },
                {
                    id: "subscriptionInvoiceTile",
                    headerKey: "SubscriptionInvoice",
                    descKey: "tour_desc_subscriptionInvoice"
                },
                {
                    id: "subscriptionHistoryTile",
                    headerKey: "subscriptionHistory",
                    descKey: "tour_desc_subscriptionHistory"
                },
                {
                    id: "idSupportTile",
                    headerKey: "supportVendor",
                    descKey: "tour_desc_support"
                },
                {
                    id: "idmanageAds",
                    headerKey: "manageAds",
                    descKey: "tour_desc_ads"
                },
                {
                    id: "idRaiseBugDevTile",
                    headerKey: "BugDetails",
                    descKey: "tour_desc_bug"
                },
                // ── Category 2: Setup & Configuration ────────────────────────────
                {
                    id: "branchTile",
                    headerKey: "manageBranchDetails",
                    descKey: "tour_desc_branch",
                    descKey_view: "tour_desc_branch_view",
                    viewOnlyRoles: ["Front Office Employee"]
                },
                {
                    id: "bedTile",
                    headerKey: "manageBedDetails",
                    descKey: "tour_desc_bed",
                    descKey_view: "tour_desc_bed_view",
                    viewOnlyRoles: ["Front Office Employee"]
                },
                {
                    id: "roomTile",
                    headerKey: "tileManageRoomDetails",
                    descKey: "tour_desc_room",
                    descKey_view: "tour_desc_room_view",
                    viewOnlyRoles: ["Front Office Employee"]
                },
                {
                    id: "customerTile",
                    headerKey: "manageExtraFacilities",
                    descKey: "tour_desc_facilities",
                    descKey_view: "tour_desc_facilities_view",
                    viewOnlyRoles: ["Front Office Employee"]
                },
                {
                    id: "id1roomTile",
                    headerKey: "maintainHostelFeatures",
                    descKey: "tour_desc_hostelFeatures",
                    descKey_view: "tour_desc_hostelFeatures_view",
                    viewOnlyRoles: ["Front Office Employee"]
                },
                {
                    id: "id2roomTile",
                    headerKey: "manageCouponDetails",
                    descKey: "tour_desc_coupon",
                    descKey_view: "tour_desc_coupon_view",
                    viewOnlyRoles: ["Front Office Employee"]
                },
                {
                    id: "id5roomTile",
                    headerKey: "manageStaff",
                    descKey: "tour_desc_staff"
                    // No viewOnlyRoles — staff tile is fully hidden for Front OfficeEmployee (not shown)
                },
                {
                    id: "idRaiseBug",
                    headerKey: "BugDetails",
                    descKey: "tour_desc_bug"
                },
                {
                    id: "id12roomTile_Sub",
                    headerKey: "tour_title_subscription",
                    descKey: "tour_desc_subscription"
                },
                {
                    id: "myProfileTile",
                    headerKey: "myProfile",
                    descKey: "tour_desc_myProfile"
                },
                // ── Category 3: Operations ────────────────────────────────────────
                {
                    id: "idBookForYourself",
                    headerKey: "bookForYourself",
                    descKey: "tour_desc_book"
                },
                {
                    id: "id3roomTile",
                    headerKey: "manageCustomerDetails",
                    descKey: "tour_desc_customer"
                    // Full access for all roles that can see it
                },
                {
                    id: "id4roomTile",
                    headerKey: "invoiceDetails",
                    descKey: "tour_desc_invoice"
                },
                {
                    id: "idinvoiceTile",
                    headerKey: "additionalInvoice",
                    descKey: "tour_desc_additionalInvoice"
                },
                {
                    id: "id8roomTile",
                    headerKey: "DepositHeader",
                    descKey: "tour_desc_deposit"
                },
                {
                    id: "id7roomTile",
                    headerKey: "payment",
                    descKey: "tour_desc_payment"
                },
                {
                    id: "TP_DamageTile",
                    headerKey: "damageTracking",
                    descKey: "tour_desc_damage"
                },
                {
                    id: "id12roomTile",
                    headerKey: "Complaintdetails",
                    descKey: "tour_desc_complaint",
                    descKey_view: "tour_desc_complaint_view",
                    viewOnlyRoles: ["Housekeeping"]
                },
                {
                    id: "id11roomTile",
                    headerKey: "customerReview",
                    descKey: "tour_desc_customerReview",
                    descKey_view: "tour_desc_customerReview_view",
                    viewOnlyRoles: ["Housekeeping"]
                },



                // ── Dashboards ────────────────────────────────────────────────────
                {
                    id: "id9roomTile",
                    headerKey: "bookingDashboard",
                    descKey: "tour_desc_bookingDashboard"
                },
                {
                    id: "id10roomTile",
                    headerKey: "paymentdashboard",
                    descKey: "tour_desc_paymentDashboard"
                },
                {
                    id: "TP_ComplaintDashBoardTile",
                    headerKey: "complainDashboard",
                    descKey: "tour_desc_complainDashboard",
                    descKey_view: "tour_desc_complainDashboard_view",
                    viewOnlyRoles: ["Housekeeping"]
                },
                {
                    id: "TP_DamageDashboard",
                    headerKey: "damageDashboard",
                    descKey: "tour_desc_damageDashboard"
                },
                // ── Footer ───────────────────────────────────────────────────────
                {
                    id: "tpftQuickLinksAcc",
                    headerKey: "tpftSetup",
                    descKey: "tour_desc_footerQuicklinks",
                    highlightSelector: ".tpft-section"
                },
                {
                    id: "tpftActivitiesAcc",
                    headerKey: "tpftActivities",
                    descKey: "tour_desc_footerActivities",
                    highlightSelector: ".tpft-section"
                },
                {
                    id: "tpftActionsAcc",
                    headerKey: "tpftActions",
                    descKey: "tour_desc_footerActions",
                    highlightSelector: ".tpft-section"
                },
                {
                    id: "idMyBookingBtn",
                    headerKey: "myProfile",
                    descKey: "tour_desc_mybookings"
                },
                {
                    id: "idRaiseBugFooterBtn",
                    headerKey: "raisebug",
                    descKey: "tour_desc_raisebug"
                },
                {
                    id: "idResetPasswordFooterBtn",
                    headerKey: "resetPasswords",
                    descKey: "tour_desc_resetPassword"
                },
                {
                    id: "AdminusermanualLink",
                    headerKey: "userManualTitle",
                    descKey: "tour_desc_userManual"
                },
                {
                    id: "idLanguageBtn",
                    headerKey: "Language",
                    descKey: "tour_desc_language"
                }
            ];

            // ── Role-aware description resolver ───────────────────────────────────
            var fnResolveDesc = function (config) {
                var bIsViewOnly = config.viewOnlyRoles &&
                    config.viewOnlyRoles.indexOf(sRole) !== -1;


                var sKey = (bIsViewOnly && config.descKey_view)
                    ? config.descKey_view
                    : config.descKey;

                return oBundle ? oBundle.getText(sKey) : sKey;
            };

            var aAllSteps = aTileConfig.map(function (config) {
                return {
                    ui5Id: config.id,
                    title: oBundle ? oBundle.getText(config.headerKey) : config.headerKey,
                    description: fnResolveDesc(config),
                    media: "",
                    highlightSelector: config.highlightSelector || ""
                };
            });

            // Include controls whose entire ancestor chain is visible. Controls parked
            // in a visible OverflowToolbar may not have a DOM node yet; keep them so the
            // tour can open the overflow menu on demand when it reaches them.
            var fnIsVisible = function (oControl) {
                var oCurrent = oControl;
                while (oCurrent) {
                    if (oCurrent.getVisible && !oCurrent.getVisible()) {
                        return false;
                    }
                    oCurrent = oCurrent.getParent && oCurrent.getParent();
                }
                return true;
            };

            this._aPendingTileSteps = aAllSteps.filter(function (step) {
                var oControl = oView.byId(step.ui5Id);
                if (!oControl || !fnIsVisible(oControl)) {
                    return false;
                }
                if (oControl.getDomRef()) {
                    return true;
                }
                var oParent = oControl.getParent && oControl.getParent();
                while (oParent) {
                    if (oParent.isA && oParent.isA("sap.m.OverflowToolbar")) {
                        return true;
                    }
                    oParent = oParent.getParent && oParent.getParent();
                }
                return false;
            });
        },
        _launchTileSteps: function () {
            if (!this._aPendingTileSteps || !this._aPendingTileSteps.length) {
                this._setStepsGuideButtonVisible(true);
                sap.m.MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("noTilesAvailable"));
                return;
            }
            this.initUniversalTour(this._aPendingTileSteps);
        },

        _cleanupTour: function () {
            BaseController.prototype._cleanupTour.apply(this, arguments);
            this._setStepsGuideButtonVisible(true);
        },

        // Raise Bug

           onSupportrequestChange: async function (oEvent) {

            const oFiles = oEvent.getParameter("files");
            if (!oFiles || oFiles.length === 0) return;

            const oView = this.getView();
            const oUploaderData = oView.getModel("UploaderData");
            const oTokenModel = oView.getModel("tokenModel");

            let aAttachments = oUploaderData.getProperty("/attachments") || [];
            let aTokens = oTokenModel.getProperty("/tokens") || [];

            const totalAfterAdd = aAttachments.length + oFiles.length;
            if (totalAfterAdd > 3) {
                sap.m.MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("canUploadMaxThree"));
                oEvent.getSource().clear();
                return;
            }

            for (let i = 0; i < oFiles.length; i++) {
                const oFile = oFiles[i];

                const bDuplicate = aAttachments.some(file => file.originalFilename === oFile.name);
                if (bDuplicate) {
                    sap.m.MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("fileALRUploaded"));
                    oEvent.getSource().clear();
                    return;
                }

                if (!oFile.type.match(/^image\/(jpeg|jpg|png)$/)) {
                    sap.m.MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("onlyJpgJpeg"));
                    oEvent.getSource().clear();
                    return;
                }
            }

            const sAppName = oView.getModel("RaiseBugModel").getProperty("/AppName") || "";
            const sBaseName = sAppName || "bug";
            const iExistingCount = aAttachments.filter(f =>
                new RegExp(`^${sBaseName} \\d+$`).test(f.filename)
            ).length;

            this.getBusyDialog();
            this._addSupportBusyProcessingRow();

            try {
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

                    const sFileName = `${sBaseName} ${iExistingCount + i + 1}`;

                    aAttachments.push({
                        originalFilename: oFile.name,
                        filename: sFileName,
                        fileType: oFile.type,
                        content: base64
                    });

                    aTokens.push({
                        key: sFileName,
                        text: sFileName
                    });
                }

                oUploaderData.setProperty("/attachments", aAttachments);
                oTokenModel.setProperty("/tokens", aTokens);
            } catch (err) {
                sap.m.MessageToast.show(err.message || this.getView().getModel("i18n").getResourceBundle().getText("failedProcessImage"));
            } finally {
                this.closeBusyDialog();
                oEvent.getSource().clear();
            }
        },

        _addSupportBusyProcessingRow: function () {
            const oModel = this.getView().getModel("tokenModel");
            oModel.setData({
                tokens: [{
                    key: "processing",
                    text: "Compressing..."
                }]
            });
        },

        onTokenDelete: function (oEvent) {
            const oItem = oEvent.getParameter("listItem");
            if (!oItem) return;

            const oCtx = oItem.getBindingContext("tokenModel");
            if (!oCtx) return;

            const sKey = oCtx.getProperty("key");
            if (!sKey) return;

            const oUploaderData = this.getView().getModel("UploaderData");
            const oTokenModel = this.getView().getModel("tokenModel");

            let aAttachments = oUploaderData.getProperty("/attachments") || [];
            let aTokens = oTokenModel.getProperty("/tokens") || [];

            aAttachments = aAttachments.filter(file => file.filename !== sKey);
            aTokens = aTokens.filter(token => token.key !== sKey);

            oUploaderData.setProperty("/attachments", aAttachments);
            oTokenModel.setProperty("/tokens", aTokens);
        },

           onAppnamechanges:function(oEvent){
 utils._LCstrictValidationComboBox(oEvent)
        },
        onBugdescriptionchnages:function(oEvent){
              utils._LCvalidateMandatoryField(oEvent)
        },
      
      

        onBugSubmit: async function(){
            const oView = this.getView();
            const oBugModel = oView.getModel("RaiseBugModel").getData();
            const oUploaderData = oView.getModel("UploaderData");

            const aAttachments = this.getView()
                .getModel("UploaderData")
                .getProperty("/attachments") || [];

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

            aAttachments.forEach((file, index) => {

                const i = index + 1;

                if (i <= 3) {
                    photoPayload[`Photo${i}`] = file.content;
                    photoPayload[`Photo${i}Name`] = file.filename;
                    photoPayload[`Photo${i}Type`] = file.fileType;
                }

            });
            var isMandatoryValid = (
                utils._LCstrictValidationComboBox(sap.ui.getCore().byId(oView.createId("RB_id_appname")), "ID") &&
                utils._LCvalidateMandatoryField(sap.ui.getCore().byId(oView.createId("RB_id_bugDescription")), "ID") &&
                utils._LCvalidateMandatoryField(sap.ui.getCore().byId(oView.createId("RB_id_RaisedBy")), "ID") &&
                utils._LCvalidateEmail(sap.ui.getCore().byId(oView.createId("RB_id_Email")), "ID")
            );

            if (!isMandatoryValid) {
                MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                return;
            }

            // IMAGE VALIDATION
            // if (!aAttachments || aAttachments.length === 0) {
            //     MessageToast.show("Please upload at least one image.");
            //     return;
            // }

            if (aAttachments.length > 3) {
                MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("canUploadthree"));
                return;
            }

            const todayDate = new Date().toISOString().split("T")[0];

            const data = {
                AppName: oBugModel.AppName,
                BugDescription: oBugModel.BugDescription,
                RaisedBy: oBugModel.RaisedBy,
                Email: oBugModel.Email,
                CreatedDate: todayDate,
                Status: "Open",
                ...photoPayload
            };
            const payload = {
                data: data
            };
            this.getBusyDialog();
            await this.ajaxCreateWithJQuery("HM_Bug", payload);
            this.closeBusyDialog()
            MessageToast.show(this.getView().getModel("i18n").getResourceBundle().getText("bugSubmittedSuccessfully"));

          this.RB_onCancelButtonPress()
        },


        // ─── Admin Booking ("Book for Yourself") ──────────────────────────────────

        TileV_onpressBookForYourself: function () {
            // Re-read HM_LoginUser on every open so newly created customers are available.
            this._aAdminBookingExistingCustomersCache = undefined;

            if (!this.getView().getModel("AdminBookingModel")) {
                this.getView().setModel(new JSONModel(this._getAdminBookingInitialData()), "AdminBookingModel");
            }

            if (!this._AdminBookingDialog) {
                sap.ui.core.Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.AdminBooking",
                    controller: this
                }).then(function (oDialog) {
                    this._AdminBookingDialog = oDialog;
                    this.getView().addDependent(oDialog);
                    this._applyAdminBookingECContainsFilter();
                    this._FragmentDatePickersReadOnly([this.getView().createId("AB_id_NC_DOB")]);
                    this._resetAdminBookingModel();
                    oDialog.open();
                    this._loadAdminBookingBranches().then(function () {
                        this._loadAdminBookingExistingCustomers();
                    }.bind(this));
                }.bind(this));
            } else {
                this._resetAdminBookingModel();
                this._FragmentDatePickersReadOnly([this.getView().createId("AB_id_NC_DOB")]);
                this._AdminBookingDialog.open();
                this._loadAdminBookingBranches().then(function () {
                    this._loadAdminBookingExistingCustomers();
                }.bind(this));
            }
        },

        _getAdminBookingInitialData: function () {
            var oDOBRange = this._getAdminBookingDOBRange();
            return {
                Branches: [],
                Rooms: [],
                AllRooms: [],
                Plans: [],
                BranchCode: "",
                RoomKey: "",
                SelectedPlan: "",
                RentDisplay: "",
                DOBFocusedDate: oDOBRange.focusedDate,
                DOBMinDate: oDOBRange.minDate,
                DOBMaxDate: oDOBRange.maxDate,
                // None selected initially. New (0) | Existing (1) | Self (2)
                CustomerType: "",
                CustomerTypeIndex: -1,
                // New Customer form data + cascade lists
                NC: this._getEmptyNewCustomer(),
                NCStates: [],
                NCCities: [],
                // Existing Customer suggestions + selected record
                EC: this._getEmptyExistingCustomer(),
                ECSuggestions: [],
                ECAllCustomers: this._aAdminBookingExistingCustomersCache || []
            };
        },

        _getAdminBookingDOBRange: function () {
            var oMaxDate = new Date();
            oMaxDate.setHours(0, 0, 0, 0);

            var oMinDate = new Date(oMaxDate);
            oMinDate.setFullYear(oMaxDate.getFullYear() - 100);

            var oFocusedDate = new Date(2000, 0, 1);
            if (oFocusedDate < oMinDate) {
                oFocusedDate = new Date(oMinDate);
            } else if (oFocusedDate > oMaxDate) {
                oFocusedDate = new Date(oMaxDate);
            }

            return {
                focusedDate: oFocusedDate,
                minDate: oMinDate,
                maxDate: oMaxDate
            };
        },

        _getEmptyNewCustomer: function () {
            return {
                Salutation: "",
                UserName: "",
                DateOfBirth: "",
                Gender: "",
                EmailID: "",
                Country: "",
                State: "",
                City: "",
                STDCode: "",
                MobileNo: "",
                Address: ""
            };
        },

        _getEmptyExistingCustomer: function () {
            return {
                UserID: "",
                Salutation: "",
                UserName: "",
                EmailID: "",
                STDCode: "",
                MobileNo: "",
                DateOfBirth: "",
                Gender: "",
                Country: "",
                State: "",
                City: "",
                Address: ""
            };
        },

        _resetAdminBookingModel: function () {
            var oModel = this.getView().getModel("AdminBookingModel");
            if (!oModel) return;
            // Re-resolve assigned branches on each open (handles re-login).
            this._sAdminBookingAssignedBranches = undefined;
            this._sAdminBookingRoomsBranch = "";
            var oDOBRange = this._getAdminBookingDOBRange();
            oModel.setData({
                Branches: oModel.getProperty("/Branches") || [],
                Rooms: [],
                AllRooms: [],
                Plans: [],
                BranchCode: "",
                RoomKey: "",
                SelectedPlan: "",
                RentDisplay: "",
                DOBFocusedDate: oDOBRange.focusedDate,
                DOBMinDate: oDOBRange.minDate,
                DOBMaxDate: oDOBRange.maxDate,
                CustomerType: "",
                CustomerTypeIndex: -1,
                NC: this._getEmptyNewCustomer(),
                NCStates: [],
                NCCities: [],
                EC: this._getEmptyExistingCustomer(),
                ECSuggestions: [],
                ECAllCustomers: this._aAdminBookingExistingCustomersCache || []
            });
        },

        // Resolve the logged-in user's own assigned branch codes from their
        // HM_CustomerContact record (by UserID), the same authoritative source
        // the BranchData "Property Name" filter uses. Returns "" for SuperAdmin
        // (meaning "all branches"). Cached for the dialog's lifetime.
        _getAdminBookingAssignedBranches: async function () {
            var oLoginModel = this.getOwnerComponent().getModel("LoginModel").getData();
            if (oLoginModel.Role === "SuperAdmin") {
                return "";
            }
            if (this._sAdminBookingAssignedBranches !== undefined) {
                return this._sAdminBookingAssignedBranches;
            }
            var sAssigned = oLoginModel.BranchCode || "";
            try {
                var oSelf = await this.ajaxReadWithJQuery("HM_CustomerContact", {
                    UserID: oLoginModel.EmployeeID
                });
                var aSelf = Array.isArray(oSelf.data) ? oSelf.data : [oSelf.data].filter(Boolean);
                if (aSelf.length && aSelf[0].BranchCode) {
                    sAssigned = aSelf[0].BranchCode;
                }
            } catch (e) {
                // Fall back to LoginModel.BranchCode on read failure.
            }
            this._sAdminBookingAssignedBranches = sAssigned;
            return sAssigned;
        },

        // Load only the branches assigned to the current user. Mirrors the
        // BranchData "Property Name" filter: the logged-in user's assigned
        // branch codes come from their own HM_CustomerContact record (by
        // UserID), not from mainModel — which isn't populated in this page's
        // context, so relying on it showed every branch to every admin.
        _loadAdminBookingBranches: async function () {
            var oModel = this.getView().getModel("AdminBookingModel");
            var oLoginModel = this.getOwnerComponent().getModel("LoginModel").getData();

            try {
                this.getBusyDialog();

                var sAssignedBranches = await this._getAdminBookingAssignedBranches();

                var filters = {};
                if (oLoginModel.Role === "SuperAdmin") {
                    filters.BranchID = "";
                } else if (oLoginModel.Role === "Admin") {
                    filters.BranchID = sAssignedBranches;
                    filters.Role = "Admin";
                } else {
                    filters.BranchID = sAssignedBranches;
                }
                filters.Status = "Active";
                var oData = await this.ajaxReadWithJQuery("HM_Branch", filters);
                var aBranchData = Array.isArray(oData.data) ? oData.data : [oData.data].filter(Boolean);

                // De-duplicate by BranchID
                var oUnique = {};
                aBranchData.forEach(function (b) {
                    if (b && b.BranchID && !oUnique[b.BranchID]) {
                        oUnique[b.BranchID] = {
                            BranchID: b.BranchID,
                            Name: b.Name,
                            City: b.City,
                            PropertyType: b.PropertyType || "",
                            GSTIN: b.GSTIN || "",
                            GSTType: b.Type || "",
                            GSTValue: b.Value || "",
                            Country: b.Country || "",
                            State: b.State || "",
                            CheckInTime: b.CheckinTime || "",
                            CheckOutTime: b.CheckoutTime || ""
                        };
                    }
                });
                var aBranches = Object.values(oUnique).sort((a, b) => a.BranchID.localeCompare(b.BranchID));
                oModel.setProperty("/Branches", aBranches);

                if (!aBranches.length) {
                    MessageToast.show(this.i18nModel.getText("adminBookingNoBranches"));
                }
            } catch (err) {
                MessageToast.show(err.message || err.responseText);
            } finally {
                this.closeBusyDialog();
            }
        },

        // Branch changed → load rooms belonging to that branch.
        // Bound to "change" (not "selectionChange"): UI5's ComboBox raises
        // selectionChange from handleInputValidation, so it also fires while
        // filtering, typing and arrowing up/down the dropdown — which ran the
        // room lookup and its busy dialog on every keystroke. "change" fires
        // only when the user commits (Enter or leaving the field).
        onAdminBookingBranchChange: async function (oEvent) {
            var oModel = this.getView().getModel("AdminBookingModel");
            var oBranchCtrl = (oEvent && oEvent.getSource()) || this.byId("AB_id_Branch");
            var sBranchCode = "";

            // Resolve the committed value. A picked item (or one UI5 auto-picked
            // from an exact typed match) exposes selectedItem; otherwise match the
            // typed text locally so a hand-typed value still resolves.
            var oSelected = oBranchCtrl && oBranchCtrl.getSelectedItem && oBranchCtrl.getSelectedItem();
            if (oSelected && oSelected.getKey()) {
                sBranchCode = oSelected.getKey();
            } else if (oBranchCtrl) {
                var sTyped = String(oBranchCtrl.getValue() || "").trim().toLowerCase();
                if (sTyped) {
                    var oMatch = (oBranchCtrl.getItems() || []).find(function (oItem) {
                        return String(oItem.getText() || "").trim().toLowerCase() === sTyped ||
                            String(oItem.getKey() || "").trim().toLowerCase() === sTyped;
                    });
                    if (oMatch) sBranchCode = oMatch.getKey();
                }
            }
            if (oBranchCtrl && sBranchCode) oBranchCtrl.setSelectedKey(sBranchCode);

            // "change" also fires when the field merely loses focus. If the same
            // branch is still loaded, skip the reload so tabbing through the form
            // does not wipe an already chosen room/plan.
            if (sBranchCode && sBranchCode === oModel.getProperty("/BranchCode") &&
                sBranchCode === this._sAdminBookingRoomsBranch) {
                return;
            }

            // Reset dependent fields
            oModel.setProperty("/BranchCode", sBranchCode);
            oModel.setProperty("/Rooms", []);
            oModel.setProperty("/AllRooms", []);
            oModel.setProperty("/RoomKey", "");
            oModel.setProperty("/Plans", []);
            oModel.setProperty("/SelectedPlan", "");
            oModel.setProperty("/RentDisplay", "");
            if (oBranchCtrl) oBranchCtrl.setValueState(sBranchCode ? "None" : "Error");
            ["AB_id_Room", "AB_id_Plan", "AB_id_CustomerType"].forEach(function (sId) {
                var oCtrl = this.byId(sId);
                if (oCtrl && oCtrl.setValueState) oCtrl.setValueState("None");
            }.bind(this));

            if (!sBranchCode) {
                this._sAdminBookingRoomsBranch = "";
                return;
            }

            try {
                this.getBusyDialog();
                var oData = await this.ajaxReadWithJQuery("HM_Rooms", {});
                var aRooms = Array.isArray(oData.commentData) ? oData.commentData : [oData.commentData].filter(Boolean);

                var normalize = v => (v ? String(v).trim().toLowerCase() : "");
                var aBranchRooms = aRooms.filter(r => normalize(r.BranchCode) === normalize(sBranchCode));

                // ExtraBed lives on the bed-type records (HM_BedType), not on HM_Rooms.
                // Fetch them for this branch and key the bed-type record by
                // "BedType - ACType" so it can be merged onto each room below.
                var oBedTypesByName = {};
                try {
                    var oBedTypeResp = await this.ajaxReadWithJQuery("BookingBedTypeRoomReadCall", { BranchCode: sBranchCode });
                    var aBedTypes = (oBedTypeResp && oBedTypeResp.data && oBedTypeResp.data.HM_BedType) || [];
                    aBedTypes.forEach(function (bt) {
                        var sBTKey = normalize((bt.Name || "") + " - " + (bt.ACType || ""));
                        oBedTypesByName[sBTKey] = bt;
                    });
                } catch (oBedTypeErr) {
                    console.error("Failed to load bed types for ExtraBed:", oBedTypeErr);
                }

                // De-duplicate rooms by BedTypeName (booking is done at bed-type level)
                var oUnique = {};
                aBranchRooms.forEach(function (r) {
                    var sKey = r.BedTypeName || r.RoomNo;
                    if (sKey && !oUnique[sKey]) {
                        // HM_Rooms stores the combined "BedType - ACType" in BedTypeName
                        // (there is no separate ACType field). Split it so the booking
                        // payload can rebuild the exact "BedType - ACType" the backend expects.
                        var sBedTypeName = r.BedTypeName || "";
                        var iSep = sBedTypeName.lastIndexOf(" - ");
                        var sBedType = iSep > -1 ? sBedTypeName.slice(0, iSep).trim() : sBedTypeName.trim();
                        var sACType = iSep > -1 ? sBedTypeName.slice(iSep + 3).trim() : "";
                        var oBedType = oBedTypesByName[normalize(sBedTypeName)] || {};
                        oUnique[sKey] = {
                            RoomKey: sKey,
                            RoomText: r.BedTypeName || r.RoomNo,
                            BedTypeName: sBedTypeName,
                            BedType: sBedType,
                            BedTypeID: oBedType.ID || "",
                            ACType: sACType,
                            BranchCode: r.BranchCode || sBranchCode,
                            Price: r.Price || "",
                            MonthPrice: r.MonthPrice || "",
                            YearPrice: r.YearPrice || "",
                            Currency: r.Currency || "",
                            Deposit: r.Deposit || "",
                            DepositCurrency: r.DepositCurrency || "",
                            NoOfPerson: oBedType.NoOfPerson || r.NoofPerson || r.NoOfPerson || "",
                            ExtraBed: oBedType.ExtraBed || 0
                        };
                    }
                });
                oModel.setProperty("/AllRooms", Object.values(oUnique));
                oModel.setProperty("/Rooms", Object.values(oUnique));
                this._sAdminBookingRoomsBranch = sBranchCode;

            // If the admin is in "Existing Customer" mode, changing branch must
            // clear only the selected customer. Existing customer lookup is global.
            if (oModel.getProperty("/CustomerType") === "Existing") {
                oModel.setProperty("/EC", this._getEmptyExistingCustomer());
                this._clearAdminBookingCustomerEmailToken();
                this._prefillAdminBookingECSuggestions();
            }
            } catch (err) {
                MessageToast.show(err.message || err.responseText);
            } finally {
                this.closeBusyDialog();
            }
        },

        // Room changed → build the available plan options from the room's prices
        onAdminBookingRoomChange:async function (oEvent) {
            var oModel = this.getView().getModel("AdminBookingModel");
            var oRoomCtrl = this.byId("AB_id_Room");
            var sRoomKey = oEvent.getParameter("selectedItem") ?
                oEvent.getParameter("selectedItem").getKey() : "";

               var sBranchCode=oModel.getProperty("/Branches").find((item)=>{ return item.BranchID===oModel.getProperty("/BranchCode")})
               const bedName = sRoomKey.replace(/\s*-\s*(AC|NON-AC)$/i, "").trim();
                const acType = sRoomKey.includes("NON-AC") ? "NON-AC" : "AC";
                
                // this.getBusyDialog();

                // try {
                //     const filter = {
                //         BranchCode: oModel.getProperty("/BranchCode") || "",
                //         ACType: acType || "",
                //         Name: bedName || "",
                //         PropertyType: sBranchCode.PropertyType || ""
                //     };

                //     const response = await this.ajaxReadWithJQuery(
                //         "HM_AvailableRooms",
                //         filter
                //     );

                //     // API returned an error response
                //     if (response?.success === false) {
                //         sap.m.MessageBox.error(
                //             response.message || "Something went wrong."
                //         );

                //         return; // STOP HERE
                //     }


                // } catch (error) {

                //     const message =
                //         error?.responseJSON?.message ||
                //         error?.response?.data?.message ||
                //         error?.message ||
                //         "Something went wrong.";

                //     sap.m.MessageBox.error(message);

                //       oRoomCtrl.setSelectedKey("");
                //       oRoomCtrl.setValue("");

                //     return; // STOP HERE

                // } finally {

                //     this.closeBusyDialog();
                // }

            oModel.setProperty("/RoomKey", sRoomKey);
            oModel.setProperty("/SelectedPlan", "");
            oModel.setProperty("/RentDisplay", "");
            if (oRoomCtrl) oRoomCtrl.setValueState(sRoomKey ? "None" : "Error");
            ["AB_id_Plan", "AB_id_CustomerType"].forEach(function (sId) {
                var oCtrl = this.byId(sId);
                if (oCtrl && oCtrl.setValueState) oCtrl.setValueState("None");
            }.bind(this));

            var oRoom = (oModel.getProperty("/AllRooms") || []).find(r => r.RoomKey === sRoomKey);
            if (!oRoom) {
                oModel.setProperty("/Plans", []);
                return;
            }

            var aPlans = [];
            if (Number(oRoom.Price) > 0) { aPlans.push({ key: "Per Day", text: "Per Day" }); }
            if (Number(oRoom.MonthPrice) > 0) { aPlans.push({ key: "Per Month", text: "Per Month" }); }
            if (Number(oRoom.YearPrice) > 0) { aPlans.push({ key: "Per Year", text: "Per Year" }); }
            oModel.setProperty("/Plans", aPlans);
        },

        // Plan changed → show the rent for that plan
        onAdminBookingPlanChange: function (oEvent) {
            var oModel = this.getView().getModel("AdminBookingModel");
            var oPlanCtrl = this.byId("AB_id_Plan");
            var sPlan = oEvent.getParameter("selectedItem") ?
                oEvent.getParameter("selectedItem").getKey() : "";

            oModel.setProperty("/SelectedPlan", sPlan);
            if (oPlanCtrl) oPlanCtrl.setValueState(sPlan ? "None" : "Error");
            var oCustomerType = this.byId("AB_id_CustomerType");
            if (oCustomerType && oCustomerType.setValueState) oCustomerType.setValueState("None");

            var oRoom = (oModel.getProperty("/AllRooms") || []).find(r => r.RoomKey === oModel.getProperty("/RoomKey"));
            if (!oRoom || !sPlan) {
                oModel.setProperty("/RentDisplay", "");
                return;
            }

            var sRent = "";
            if (sPlan === "Per Day") { sRent = oRoom.Price; }
            else if (sPlan === "Per Month") { sRent = oRoom.MonthPrice; }
            else if (sPlan === "Per Year") { sRent = oRoom.YearPrice; }

            var sCurrency = (oRoom.Currency || "INR").trim();

            // Fix: Call fromatNumber using the imported Formatter module
            var sFormattedAmount = Formatter.fromatNumber(sRent);

            var sFinalDisplayText = sFormattedAmount ? (sCurrency + " " + sFormattedAmount + " / " + sPlan).trim() : "";

            oModel.setProperty("/RentDisplay", sFinalDisplayText);
        },

        // ─── Customer type (Self / New / Existing) ─────────────────────────────

        onAdminBookingCustomerTypeChange: function (oEvent) {
            var oModel = this.getView().getModel("AdminBookingModel");
            var iIndex = oEvent.getParameter("selectedIndex");
            var sType = iIndex === 0 ? "New" : (iIndex === 1 ? "Existing" : "Self");
            oModel.setProperty("/CustomerTypeIndex", iIndex);
            oModel.setProperty("/CustomerType", sType);
            if (oEvent.getSource && oEvent.getSource().setValueState) {
                oEvent.getSource().setValueState("None");
            }

            // Reset the customer sub-forms when switching modes so stale data
            // from a previous selection never leaks into the booking.
            oModel.setProperty("/NC", this._getEmptyNewCustomer());
            oModel.setProperty("/NCStates", []);
            oModel.setProperty("/NCCities", []);
            oModel.setProperty("/EC", this._getEmptyExistingCustomer());
            oModel.setProperty("/ECSuggestions", []);
            oModel.setProperty("/ECAllCustomers", this._aAdminBookingExistingCustomersCache || []);
            this._clearAdminBookingCustomerEmailToken();
            this._clearAdminBookingCustomerValueStates();

            // Existing Customer lookup is loaded once globally and filtered locally.
            if (sType === "Existing") {
                this._loadAdminBookingExistingCustomers();
            }
        },

        // Clear the Existing Customer selection (ComboBox) so a stale
        // customer never leaks into the booking when switching modes/branches.
        _clearAdminBookingCustomerEmailToken: function () {
            var oCb = this.byId("AB_id_EC_Email");
            if (!oCb) return;
            if (oCb.setSelectedKey) {
                oCb.setSelectedKey("");
            }
            if (oCb.setValue) {
                oCb.setValue("");
            }
            if (oCb.setValueState) {
                oCb.setValueState("None");
            }
        },

        _hasAdminBookingExistingCustomerToken: function () {
            var oCb = this.byId("AB_id_EC_Email");
            return !!(oCb && oCb.getSelectedKey && oCb.getSelectedKey());
        },

        _clearAdminBookingCustomerValueStates: function () {
            ["AB_id_Branch", "AB_id_Room", "AB_id_Plan", "AB_id_CustomerType",
                "AB_id_NC_Salutation", "AB_id_NC_Name", "AB_id_NC_DOB", "AB_id_NC_Gender",
                "AB_id_NC_Email", "AB_id_NC_Country", "AB_id_NC_State", "AB_id_NC_City",
                "AB_id_NC_STD", "AB_id_NC_Mobile", "AB_id_NC_Address", "AB_id_EC_Email"
            ].forEach(function (sId) {
                var oCtrl = this.byId(sId);
                if (oCtrl && oCtrl.setValueState) {
                    oCtrl.setValueState("None");
                }
            }.bind(this));
        },

        _validateAdminBookingBaseFields: function () {
            var bValid = true;
            var aFields = [
                { id: "AB_id_Branch", modelPath: "/BranchCode" },
                { id: "AB_id_Room", modelPath: "/RoomKey" },
                { id: "AB_id_Plan", modelPath: "/SelectedPlan" },
                { id: "AB_id_CustomerType", modelPath: "/CustomerType" }
            ];
            var oModel = this.getView().getModel("AdminBookingModel");

            aFields.forEach(function (oField) {
                var oControl = this.byId(oField.id);
                var bFieldValid = !!oModel.getProperty(oField.modelPath);
                if (oControl && oControl.setValueState) {
                    oControl.setValueState(bFieldValid ? "None" : "Error");
                }
                bValid = bValid && bFieldValid;
            }.bind(this));

            return bValid;
        },

        // ─── Option A: New Customer (mirrors Hostel onSignUp rules) ────────────

        onAdminBookingNCNameLive: function (oEvent) {
            utils._LCvalidateName(oEvent);
        },

        onAdminBookingNCSalutationChange: function (oEvent) {
            var oSalutation = oEvent.getSource();
            var sKey = oSalutation.getSelectedKey();
            var oGender = this.byId("AB_id_NC_Gender");
            var oModel = this.getView().getModel("AdminBookingModel");

            oModel.setProperty("/NC/Gender", "");
            if (oGender) {
                oGender.setSelectedKey("");
                oGender.setEnabled(true);
            }

            if (sKey === "Mr.") {
                oModel.setProperty("/NC/Gender", "Male");
                if (oGender) {
                    oGender.setSelectedKey("Male");
                    oGender.setEnabled(false);
                }
            } else if (sKey === "Ms." || sKey === "Mrs.") {
                oModel.setProperty("/NC/Gender", "Female");
                if (oGender) {
                    oGender.setSelectedKey("Female");
                    oGender.setEnabled(false);
                }
            }

            utils._LCstrictValidationSelect(oSalutation);
        },

        onAdminBookingNCEmailLive: function (oEvent) {
            utils._LCvalidateEmail(oEvent);
        },

        // Email is the FIRST field in the New Customer form. When the admin
        // leaves it (change event), check globally whether this email already
        // exists in HM_Login. If it does, offer to reuse that record instead of
        // making the admin fill the whole form only to fail on a duplicate at
        // Book Now. Identity is global (keyed by email); the booking associates
        // them with the selected branch.
        onAdminBookingNCEmailExistsCheck: async function (oEvent) {
            // Only proceed once the email is well-formed.
            if (!utils._LCvalidateEmail(oEvent)) return;

            var sEmail = (oEvent.getSource().getValue() || "").trim();
            if (!sEmail) return;

            try {
                this.getBusyDialog();
                var oRead = await this.ajaxReadWithJQuery("HM_Login", { EmailID: sEmail });
                var oExisting = (Array.isArray(oRead.data) ? oRead.data[0] : oRead.data) || null;
                this.closeBusyDialog();

                if (!oExisting || !oExisting.UserID) return; // genuinely new → keep filling the form

                // Booking needs branch/room/plan before we can route. Seed first;
                // if incomplete, _seedAdminBookingHostelModel already toasts.
                if (!this._seedAdminBookingHostelModel()) return;

                this._confirmAdminBookingReuseExisting(oExisting);
            } catch (err) {
                this.closeBusyDialog();
                this._clearAdminBookingHostelState();
                // A failed pre-check shouldn't block creating a new customer;
                // the Book Now path still guards against duplicates.
            }
        },

        onAdminBookingNCAddressChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        // DOB change → validate 0–100 age and store yyyy-MM-dd, returns boolean
        // (used both as a change handler and as a validation gate in Book Now).
        onAdminBookingNCDOBChange: function (oEventOrControl) {
            var oDatePicker = (oEventOrControl && typeof oEventOrControl.getSource === "function")
                ? oEventOrControl.getSource() : oEventOrControl;
            var oModel = this.getView().getModel("AdminBookingModel");
            if (!oDatePicker) return false;

            var raw = oDatePicker.getDateValue();
            var oRange = this._getAdminBookingDOBRange();
            if (!raw) {
                oDatePicker.setValueState("Error");
                oDatePicker.setValueStateText(this.getView().getModel("i18n").getResourceBundle().getText("dateofBirthisRequired"));
                oModel.setProperty("/NC/DateOfBirth", "");
                return false;
            }
            raw.setHours(0, 0, 0, 0);
            if (raw < oRange.minDate || raw > oRange.maxDate) {
                oDatePicker.setValueState("Error");
                oDatePicker.setValueStateText(this.getView().getModel("i18n").getResourceBundle().getText("ageBetween"));
                oModel.setProperty("/NC/DateOfBirth", "");
                return false;
            }
            oDatePicker.setValueState("None");
            var yyyy = raw.getFullYear();
            var mm = String(raw.getMonth() + 1).padStart(2, "0");
            var dd = String(raw.getDate()).padStart(2, "0");
            oModel.setProperty("/NC/DateOfBirth", yyyy + "-" + mm + "-" + dd);
            return true;
        },

        // Country → filter states + auto STD (uses component State/City models)
        onAdminBookingNCCountryChange: function (oEvent) {
            var oCountry = oEvent ? oEvent.getSource() : this.byId("AB_id_NC_Country");
            if (!oCountry) return;

            var oModel = this.getView().getModel("AdminBookingModel");
            var oCountryModel = this.getOwnerComponent().getModel("CountryModel");
            var oStateModel = this.getOwnerComponent().getModel("StateModel");

            if (!oCountryModel) return;

            if (oEvent) {
                utils._LCvalidateMandatoryField(oEvent);
                oModel.setProperty("/NC/State", "");
                oModel.setProperty("/NC/City", "");
                oModel.setProperty("/NCStates", []);
                oModel.setProperty("/NCCities", []);
            }

            var aCountries = oCountryModel.getData() || [];
            var oMatch = this._findBestMatch(oModel.getProperty("/NC/Country"), aCountries, "countryName");
            if (oMatch) {
                oCountry.setSelectedKey(oMatch.countryName);
                var sCountryCode = oMatch.code;
                var allStates = oStateModel ? (oStateModel.getData() || []) : [];
                oModel.setProperty("/NCStates", allStates.filter(function (s) {
                    return s.countryCode === sCountryCode;
                }));
                var oMobile = this.byId("AB_id_NC_Mobile");
                if (oMobile) oMobile.setMaxLength(sCountryCode === "IN" ? 10 : 18);
                this._autoSelectNCSTD(sCountryCode);
            }
        },

        // State → filter cities
        onAdminBookingNCStateChange: function (oEvent) {
            var oState = oEvent ? oEvent.getSource() : this.byId("AB_id_NC_State");
            var oModel = this.getView().getModel("AdminBookingModel");
            var oCityModel = this.getOwnerComponent().getModel("CityModel");

            if (oEvent) {
                utils._LCvalidateMandatoryField(oEvent);
                oModel.setProperty("/NC/City", "");
                oModel.setProperty("/NCCities", []);
            }

            var aFilteredStates = oModel.getProperty("/NCStates") || [];
            var oMatch = this._findBestMatch(oModel.getProperty("/NC/State"), aFilteredStates, "stateName");
            if (oMatch) {
                oState.setSelectedKey(oMatch.stateName);
                var sStateName = oMatch.stateName;
                var oCountry = this.byId("AB_id_NC_Country");
                var sCountryCode = (oCountry.getSelectedItem() && oCountry.getSelectedItem().getAdditionalText()
                    ? oCountry.getSelectedItem().getAdditionalText().trim() : "IN");
                var allCities = oCityModel ? (oCityModel.getData() || []) : [];
                oModel.setProperty("/NCCities", allCities.filter(function (c) {
                    return c.countryCode === sCountryCode && c.stateName === sStateName;
                }));
            }
        },

        // City → fuzzy match selection
        onAdminBookingNCCityChange: function (oEvent) {
            var oCityCtrl = oEvent ? oEvent.getSource() : this.byId("AB_id_NC_City");
            var oModel = this.getView().getModel("AdminBookingModel");

            if (oEvent) utils._LCvalidateMandatoryField(oEvent);

            var aFilteredCities = oModel.getProperty("/NCCities") || [];
            var sSearch = oModel.getProperty("/NC/City");
            var oMatch = this._findBestMatch(sSearch, aFilteredCities, "cityName");
            if (oMatch) {
                oCityCtrl.setSelectedKey(oMatch.cityName);
                oModel.setProperty("/NC/City", oMatch.cityName);
                oCityCtrl.setValueState("None");
            } else {
                oModel.setProperty("/NC/City", sSearch);
            }
        },

        _autoSelectNCSTD: function (sCode) {
            var oSTD = this.byId("AB_id_NC_STD");
            var oModel = this.getView().getModel("AdminBookingModel");
            if (!oSTD) return;
            var oItem = oSTD.getItems().find(function (i) {
                return i.getAdditionalText() === sCode;
            });
            if (oItem) {
                oSTD.setSelectedKey(oItem.getKey());
                oModel.setProperty("/NC/STDCode", oItem.getKey());
            }
        },

        // Fuzzy match a typed value against a list (mirrors Hostel _findBestMatch).
        _findBestMatch: function (sInput, aItems, sPropertyName) {
            if (!sInput || !aItems || aItems.length === 0) return null;
            var sNormInput = sInput.toLowerCase().trim().replace(/[^a-z0-9]/g, "");
            var oMatch = aItems.find(function (item) {
                return item[sPropertyName].toLowerCase().trim() === sInput.toLowerCase().trim();
            });
            if (!oMatch) {
                oMatch = aItems.find(function (item) {
                    var sNormItem = item[sPropertyName].toLowerCase().trim().replace(/[^a-z0-9]/g, "");
                    return sNormItem.includes(sNormInput) || sNormInput.includes(sNormItem);
                });
            }
            return oMatch;
        },

        onAdminBookingNCSTDChange: function (oEvent) {
            var oSTD = oEvent.getSource();
            var sValue = (oSTD.getValue() || "").trim();
            var oMobile = this.byId("AB_id_NC_Mobile");
            var oModel = this.getView().getModel("AdminBookingModel");
            if (!sValue) {
                oSTD.setValueState("Error");
                oSTD.setValueStateText(this.getView().getModel("i18n").getResourceBundle().getText("stdCodeRequired"));
                oModel.setProperty("/NC/STDCode", "");
                return;
            }
            var STD_REGEX = /^\+[1-9][0-9]*$/;
            if (!STD_REGEX.test(sValue)) {
                oSTD.setValueState("Error");
                oSTD.setValueStateText(this.getView().getModel("i18n").getResourceBundle().getText("startNoLeading"));
                oModel.setProperty("/NC/STDCode", "");
            } else {
                oSTD.setValueState("None");
                if (oMobile) oMobile.setMaxLength(sValue === "+91" ? 10 : 18);
                oModel.setProperty("/NC/STDCode", sValue);
            }
        },

        onAdminBookingNCMobileLive: function (oEvent) {
            var isValid = utils._LCvalidateMandatoryField(oEvent);
            if (!isValid) return;
            var oInput = oEvent.getSource();
            var val = oInput.getValue().replace(/\D/g, "");
            oInput.setValue(val);

            var oSTD = this.byId("AB_id_NC_STD");
            var stdRaw = (oSTD && oSTD.getValue()) || "";
            var std = stdRaw.startsWith("+") ? stdRaw : "+" + stdRaw;

            if (!val) return oInput.setValueState("None");
            if (!std || std === "+") {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                return;
            }
            var valid = utils._LCvalidateISDmobile(oInput, std);
            oInput.setValueState(valid ? "None" : "Error");
            if (!valid) {
                oInput.setValueStateText(std === "+91"
                    ? this.i18nModel.getText("MSmobileNoValueStateIN")
                    : this.i18nModel.getText("MSmobileNoValueStateINT"));
            }
        },

        // Validate in the same order the New Customer fields are shown in the dialog.
        _validateAdminBookingNewCustomer: function () {
            var oModel = this.getView().getModel("AdminBookingModel");
            var sSTD = this.byId("AB_id_NC_STD").getValue() || oModel.getProperty("/NC/STDCode");
            return (
                utils._LCvalidateEmail(this.byId("AB_id_NC_Email"), "ID") &&
                utils._LCstrictValidationSelect(this.byId("AB_id_NC_Salutation")) &&
                utils._LCvalidateName(this.byId("AB_id_NC_Name"), "ID") &&
                this.onAdminBookingNCDOBChange(this.byId("AB_id_NC_DOB")) &&
                utils._LCstrictValidationSelect(this.byId("AB_id_NC_Gender")) &&
                utils._LCvalidateMandatoryField(this.byId("AB_id_NC_Country"), "ID") &&
                utils._LCvalidateMandatoryField(this.byId("AB_id_NC_State"), "ID") &&
                utils._LCvalidateMandatoryField(this.byId("AB_id_NC_City"), "ID") &&
                utils._LCvalidateMandatoryField(this.byId("AB_id_NC_STD"), "ID") &&
                utils._LCvalidateISDmobile(this.byId("AB_id_NC_Mobile"), sSTD) &&
                utils._LCvalidateAddress(this.byId("AB_id_NC_Address"))
            );
        },

        // ─── Option B: Existing Customer (autocomplete via ComboBox) ─────────

        // Load HM_LoginUser globally without branch/role/email filters. This runs once
        // per dialog open and the cached list is filtered locally while typing.
        _loadAdminBookingExistingCustomers: async function () {
            var oModel = this.getView().getModel("AdminBookingModel");

            if (Array.isArray(this._aAdminBookingExistingCustomersCache)) {
                oModel.setProperty("/ECAllCustomers", this._aAdminBookingExistingCustomersCache);
                this._prefillAdminBookingECSuggestions();
                return;
            }

            try {
                this.getBusyDialog();
                //here i have to work: Mateen
                var oData = await this.ajaxReadWithJQuery("HM_LoginUser", {Status: "Active"});
                var aRows = Array.isArray(oData.data) ? oData.data : [oData.data].filter(Boolean);

                var oSeen = {};
                var aCustomers = [];
                aRows.forEach(function (oRow) {
                    var sEmail = oRow && oRow.EmailID;
                    if (sEmail && !oSeen[sEmail]) {
                        oSeen[sEmail] = true;
                        aCustomers.push(oRow);
                    }
                });

                this._aAdminBookingExistingCustomersCache = aCustomers;
                oModel.setProperty("/ECAllCustomers", aCustomers);
                this._prefillAdminBookingECSuggestions();
            } catch (err) {
                oModel.setProperty("/ECAllCustomers", []);
                oModel.setProperty("/ECSuggestions", []);
                MessageToast.show(this.i18nModel.getText("adminBookingCustomerReadFailed"));
            } finally {
                this.closeBusyDialog();
            }
        },

        // Bind the FULL existing-customer list to the ComboBox and let the
        // control filter it natively as the user types (see the "contains"
        // filter installed by _applyAdminBookingECContainsFilter). Rebuilding
        // the bound list per keystroke is what previously broke live filtering
        // — replacing items mid-type resets the control's own type-ahead — so we
        // no longer touch /ECSuggestions on each keystroke.
        _buildAdminBookingECSuggestions: function () {
            var aCustomers = this.getView().getModel("AdminBookingModel").getProperty("/ECAllCustomers") || [];
            return aCustomers.map(function (oRow) {
                return {
                    EmailID: oRow.EmailID,
                    UserID: oRow.UserID || "",
                    UserName: oRow.UserName || ""
                };
            });
        },

        // Install a case-insensitive "contains" filter on the EC ComboBox so a
        // partial term (e.g. "232") matches "test232@test.tt", not only a
        // prefix. Default ComboBox filtering is "starts-with". Set once.
        _applyAdminBookingECContainsFilter: function () {
            var oCb = this.byId("AB_id_EC_Email");
            if (!oCb || !oCb.setFilterFunction) return;
            oCb.setFilterFunction(function (sTerm, oItem) {
                var sNeedle = String(sTerm || "").toLowerCase();
                var sEmail = String(oItem.getText() || "").toLowerCase();
                var sName = String(oItem.getAdditionalText() || "").toLowerCase();
                return sEmail.indexOf(sNeedle) !== -1 || sName.indexOf(sNeedle) !== -1;
            });
        },

        _prefillAdminBookingECSuggestions: function () {
            if (this._hasAdminBookingExistingCustomerToken()) {
                return;
            }
            this.getView().getModel("AdminBookingModel").setProperty(
                "/ECSuggestions",
                this._buildAdminBookingECSuggestions()
            );
        },

        // Case-insensitive exact lookup of an email in the master customer
        // list (/ECAllCustomers). Used by both dropdown selection and free-text
        // change validation to resolve a typed/picked email to its full record.
        _findAdminBookingECUser: function (sEmail) {
            var sNeedle = String(sEmail || "").toLowerCase();
            if (!sNeedle) return null;
            var aCustomers = this.getView().getModel("AdminBookingModel").getProperty("/ECAllCustomers") || [];
            return aCustomers.find(function (oRow) {
                return String(oRow.EmailID || "").toLowerCase() === sNeedle;
            }) || null;
        },

        // Populate /EC read-only details + booking identity from a cached
        // HM_LoginUser row. selectedKey is two-way bound to /EC/EmailID, so
        // setting it here reflects the pick in the ComboBox. The full customer
        // list is bound to items, so the selected key always resolves.
        _selectAdminBookingExistingCustomer: function (oUser) {
            var oModel = this.getView().getModel("AdminBookingModel");
            var sEmail = oUser.EmailID || "";
            oModel.setProperty("/EC", {
                UserID: oUser.UserID || "",
                Salutation: oUser.Salutation || "",
                UserName: oUser.UserName || "",
                EmailID: sEmail,
                STDCode: oUser.STDCode || "",
                MobileNo: oUser.MobileNo || "",
                DateOfBirth: this._formatAdminBookingDOB(oUser.DateOfBirth),
                Gender: oUser.Gender || "",
                Country: oUser.Country || "",
                State: oUser.State || "",
                City: oUser.City || "",
                Address: oUser.Address || ""
            });
        },

        _resetAdminBookingECSelection: function () {
            this.getView().getModel("AdminBookingModel").setProperty("/EC", this._getEmptyExistingCustomer());
        },

        // Picking an item from the dropdown → populate the read-only details
        // and booking identity. Validation uses the full master list, not the
        // capped dropdown slice.
        onAdminBookingECSelectionChange: function (oEvent) {
            var oCb = oEvent.getSource();
            var oItem = oEvent.getParameter("selectedItem");
            var sEmail = oItem ? oItem.getKey() : "";

            if (!sEmail) {
                this._resetAdminBookingECSelection();
                oCb.setValueState("None");
                return;
            }

            var oUser = this._findAdminBookingECUser(sEmail);
            if (oUser) {
                this._selectAdminBookingExistingCustomer(oUser);
                oCb.setValueState("None");
            } else {
                this._resetAdminBookingECSelection();
                oCb.setValueState("Error");
                MessageToast.show(this.i18nModel.getText("adminBookingECNoResults"));
            }
        },

        // Free-text validation: a plain ComboBox allows typing arbitrary text.
        // When the user leaves the field, the typed value is matched against the
        // FULL master list (/ECAllCustomers) — NOT the capped /ECSuggestions
        // slice — so a valid email that fell outside the top-50 dropdown page is
        // still accepted (auto-selected) instead of falsely rejected. Only a
        // value that matches no known customer is rejected.
        onAdminBookingECEmailChange: function (oEvent) {
            var oCb = oEvent.getSource();
            var sValue = String(oCb.getValue() || "").trim();
            var sSelectedKey = oCb.getSelectedKey();

            // Picked from the dropdown → selectionChange already populated /EC.
            if (sSelectedKey) {
                oCb.setValueState("None");
                return;
            }
            // Empty field → nothing to validate.
            if (!sValue) {
                this._resetAdminBookingECSelection();
                oCb.setValueState("None");
                return;
            }
            // Free text with no dropdown pick: exact-match against the full
            // master list. Found → select it; not found → reject.
            var oUser = this._findAdminBookingECUser(sValue);
            if (oUser) {
                this._selectAdminBookingExistingCustomer(oUser);
                oCb.setValueState("None");
            } else {
                this._resetAdminBookingECSelection();
                oCb.setValueState("Error");
                MessageToast.show(this.i18nModel.getText("adminBookingECNoResults"));
            }
        },

        _formatAdminBookingDOB: function (vDate) {
            if (!vDate) return "";
            if (typeof vDate === "string" && vDate.indexOf("/") > -1) return vDate;

            var oDate = new Date(vDate);
            if (isNaN(oDate.getTime())) return String(vDate || "");

            return [
                String(oDate.getDate()).padStart(2, "0"),
                String(oDate.getMonth() + 1).padStart(2, "0"),
                oDate.getFullYear()
            ].join("/");
        },

        _clearAdminBookingHostelState: function () {
            var oHostelModel = sap.ui.getCore().getModel("HostelModel");
            if (oHostelModel && oHostelModel.getProperty("/ReturnRoute") === "TilePage") {
                oHostelModel.setData({});
                oHostelModel.refresh(true);
            }
        },

        // Seed the room/branch part of HostelModel that is common to every mode.
        // Returns the seeded core HostelModel, or null if branch/room/plan invalid.
        _seedAdminBookingHostelModel: function () {
            this._clearAdminBookingHostelState();
            var oModel = this.getView().getModel("AdminBookingModel");
            var sBranchCode = oModel.getProperty("/BranchCode");
            var sRoomKey = oModel.getProperty("/RoomKey");
            var sPlan = oModel.getProperty("/SelectedPlan");

            if (!this._validateAdminBookingBaseFields()) {
                MessageToast.show(this.i18nModel.getText("adminBookingSelectBranchRoomPlan"));
                return null;
            }

            var oRoom = (oModel.getProperty("/AllRooms") || []).find(function (r) {
                return r.RoomKey === sRoomKey;
            });
            if (!oRoom) {
                MessageToast.show(this.i18nModel.getText("adminBookingSelectBranchRoomPlan"));
                return null;
            }

            var oBranch = (oModel.getProperty("/Branches") || []).find(function (b) {
                return b.BranchID === sBranchCode;
            }) || {};

            var sRent = "";
            if (sPlan === "Per Day") { sRent = oRoom.Price; }
            else if (sPlan === "Per Month") { sRent = oRoom.MonthPrice; }
            else if (sPlan === "Per Year") { sRent = oRoom.YearPrice; }

            var oHostelModel = sap.ui.getCore().getModel("HostelModel");
            if (!oHostelModel) {
                oHostelModel = new JSONModel({});
                sap.ui.getCore().setModel(oHostelModel, "HostelModel");
            }
            // Seed a fresh booking context (avoid stale data from a prior booking)
            oHostelModel.setData({
                BranchCode: sBranchCode,
                Area: oBranch.Name || "",
                BranchName: oBranch.Name || "",
                RoomType: oRoom.BedTypeName,
                BedType: oRoom.BedType,
                BedTypeID: oRoom.BedTypeID || "",
                ACType: oRoom.ACType,
                Price: oRoom.Price || 0,
                MonthPrice: oRoom.MonthPrice || 0,
                YearPrice: oRoom.YearPrice || 0,
                Currency: oRoom.Currency,
                Deposit: oRoom.Deposit || "",
                DepositCurrency: oRoom.DepositCurrency || "",
                Capacity: oRoom.NoOfPerson || "",
                ExtraBed: oRoom.ExtraBed || 0,
                PropertyType: oBranch.PropertyType || "",
                GSTIN: oBranch.GSTIN || "",
                PropertyGSTIN: oBranch.GSTIN || "",
                GSTType: oBranch.GSTType || "",
                GSTValue: oBranch.GSTValue || "",
                Country: oBranch.Country || "",
                State: oBranch.State || "",
                CheckInTime: oBranch.CheckInTime || "",
                CheckOutTime: oBranch.CheckOutTime || "",
                SelectedPriceType: sPlan,
                SelectedPriceValue: sRent,
                FinalPrice: sRent,
                AppliedCoupons: [],
                // Tells the booking flow to come back here once finished/cancelled
                ReturnRoute: "TilePage"
            });

            return oHostelModel;
        },

        // Overlay a customer's identity onto HostelModel so the booking is made
        // on their behalf (not the logged-in admin). BookingOnBehalf tells the
        // Booking page not to overwrite these with the admin's LoginModel.
        _applyAdminBookingCustomerIdentity: function (oHostelModel, oCustomer) {
            oHostelModel.setProperty("/BookingOnBehalf", true);
            oHostelModel.setProperty("/UserID", oCustomer.UserID || "");
            oHostelModel.setProperty("/Salutation", oCustomer.Salutation || "Mr.");
            oHostelModel.setProperty("/FullName", oCustomer.UserName || "");
            oHostelModel.setProperty("/CustomerEmail", oCustomer.EmailID || "");
            oHostelModel.setProperty("/STDCode", oCustomer.STDCode || "+91");
            oHostelModel.setProperty("/MobileNo", oCustomer.MobileNo || "");
            oHostelModel.setProperty("/Gender", oCustomer.Gender || "");
            oHostelModel.setProperty("/DateOfBirth", oCustomer.DateOfBirth || "");
            oHostelModel.setProperty("/Country", oCustomer.Country || "");
            oHostelModel.setProperty("/State", oCustomer.State || "");
            oHostelModel.setProperty("/City", oCustomer.City || "");
            oHostelModel.setProperty("/Address", oCustomer.Address || "");
            oHostelModel.setProperty("/GSTIN", oCustomer.Address || "");

        },

        // Book Now → dispatch on the selected customer type.
        onAdminBookingBookNow: function () {
            var sType = this.getView().getModel("AdminBookingModel").getProperty("/CustomerType");
            if (!this._validateAdminBookingBaseFields()) {
                this._clearAdminBookingHostelState();
                MessageToast.show(sType ? this.i18nModel.getText("adminBookingSelectBranchRoomPlan") : this.i18nModel.getText("adminBookingSelectCustomerType"));
                return;
            }
            if (!sType) {
                this._clearAdminBookingHostelState();
                MessageToast.show(this.i18nModel.getText("adminBookingSelectCustomerType"));
                return;
            }
            if (sType === "New") {
                this._adminBookingBookNowNewCustomer();
            } else if (sType === "Existing") {
                this._adminBookingBookNowExistingCustomer();
            } else {
                this._adminBookingBookNowSelf();
            }
        },

        // Option C: Self Booking — unchanged baseline behavior.
        _adminBookingBookNowSelf: function () {
            var oHostelModel = this._seedAdminBookingHostelModel();
            if (!oHostelModel) return;
            oHostelModel.setProperty("/BookingOnBehalf", false);
            this._closeAdminBookingDialog();
            this.getOwnerComponent().getRouter().navTo("RouteBooking");
        },

        // Option A: New Customer — register in HM_Login, read it back, then
        // route into booking on behalf of the newly created customer.
        //
        // Identity in HM_Login is GLOBAL and keyed by email, while the
        // Existing-Customer list is scoped to the selected branch. So a person
        // can be "new to this branch" yet already exist in the system (e.g. they
        // booked at another branch). A blind insert would fail on the duplicate
        // email. Instead we look the email up globally first and, if it already
        // exists, offer to reuse that record (the booking itself associates them
        // with this branch).
        _adminBookingBookNowNewCustomer: async function () {
            if (!this._validateAdminBookingNewCustomer()) {
                this._clearAdminBookingHostelState();
                MessageToast.show(this.i18nModel.getText("adminBookingNCFillAllFields"));
                return;
            }
            if (!this._seedAdminBookingHostelModel()) return;

            var oModel = this.getView().getModel("AdminBookingModel");
            var oNC = oModel.getProperty("/NC");
            var sEmail = (oNC.EmailID || "").trim();

            var oExisting = null;
            try {
                this.getBusyDialog();
                // Global lookup by email only (NO branch filter). HM_Login returns
                // an auth-style error when the email is not found, so that error
                // means "new customer" here and must not block registration.
                var oRead = await this.ajaxReadWithJQuery("HM_Login", { EmailID: sEmail });
                oExisting = (Array.isArray(oRead.data) ? oRead.data[0] : oRead.data) || null;
            } catch (err) {
                oExisting = null;
            } finally {
                this.closeBusyDialog();
            }

            if (oExisting && oExisting.UserID) {
                // Already in the system → ask the admin to reuse it instead
                // of erroring on a duplicate email.
                this._confirmAdminBookingReuseExisting(oExisting);
                return;
            }

            // Genuinely new → create the record, then book.
            await this._adminBookingCreateAndBookNewCustomer(oNC, sEmail);
        },

        // The email already exists globally. Confirm with the admin, and on OK
        // reuse that record for this branch's booking (no new HM_Login row). On
        // Cancel, clear the email field so a different one can be entered.
        _confirmAdminBookingReuseExisting: function (oExisting) {
            var sName = oExisting.UserName || oExisting.EmailID;
            var sMobile = ((oExisting.STDCode || "") + " " + (oExisting.MobileNo || "")).trim();
            var sMsg = this.i18nModel.getText("adminBookingEmailExistsReuse", [sName, sMobile]);
            MessageBox.confirm(sMsg, {
                title: this.i18nModel.getText("adminBookingEmailExistsTitle"),
                styleClass: "myUnifiedBtn",
                contentWidth: "500px",                
                onClose: function (sAction) {
                    if (sAction === MessageBox.Action.OK) {
                        var oHostelModel = sap.ui.getCore().getModel("HostelModel");
                        this._applyAdminBookingCustomerIdentity(oHostelModel, oExisting);
                        this._closeAdminBookingDialog();
                        this.getOwnerComponent().getRouter().navTo("RouteBooking");
                    } else {
                        this._clearAdminBookingHostelState();
                        // Declined reuse → clear the email so they can enter another.
                        var oModel = this.getView().getModel("AdminBookingModel");
                        oModel.setProperty("/NC/EmailID", "");
                        var oEmail = this.byId("AB_id_NC_Email");
                        if (oEmail) {
                            oEmail.setValue("");
                            oEmail.setValueState("None");
                            oEmail.focus();
                        }
                    }
                }.bind(this)
            });
        },

        // Create a brand-new HM_Login customer, read it back for the
        // authoritative record (UserID, etc.), then route into booking.
        _adminBookingCreateAndBookNewCustomer: async function (oNC, sEmail) {
            var TimeDate = new Date().toISOString().replace("T", " ").slice(0, 19);

            // Same registration payload shape as onSignUp (password omitted —
            // admin is booking on the customer's behalf).
            var payload = {
                data: {
                    Salutation: oNC.Salutation,
                    UserName: (oNC.UserName || "").trim(),
                    Role: "Customer",
                    Type: "Customer",
                    EmailID: sEmail,
                    STDCode: oNC.STDCode,
                    MobileNo: oNC.MobileNo,
                    Status: "Active",
                    TimeDate: TimeDate,
                    DateOfBirth: oNC.DateOfBirth || "",
                    Gender: oNC.Gender,
                    Country: oNC.Country,
                    State: oNC.State,
                    City: oNC.City,
                    Address: (oNC.Address || "").trim()
                }
            };

            try {
                this.getBusyDialog();
                var oResp = await this.ajaxCreateWithJQuery("HM_Login", payload);
                if (oResp && oResp.success === false) {
                    this._clearAdminBookingHostelState();
                    MessageBox.error(oResp.message || this.i18nModel.getText("adminBookingRegisterFailed"), {
                        title: this.getView().getModel("i18n").getResourceBundle().getText("registrationFailed"),
                        styleClass: "myUnifiedBtn"
                    });
                    return;
                }

                // Read back the newly created customer so the booking carries
                // their authoritative HM_Login record (UserID, etc.).
                var oRead = await this.ajaxReadWithJQuery("HM_Login", {
                    EmailID: sEmail,
                    Role: "Customer"
                });
                var oUser = (Array.isArray(oRead.data) ? oRead.data[0] : oRead.data) || null;
                if (!oUser || !oUser.UserID) {
                    this._clearAdminBookingHostelState();
                    MessageBox.error(this.i18nModel.getText("adminBookingCustomerReadFailed"), {
                        title: this.getView().getModel("i18n").getResourceBundle().getText("registrationFailed"),
                        styleClass: "myUnifiedBtn"
                    });
                    return;
                }

                var oHostelModel = sap.ui.getCore().getModel("HostelModel");
                this._applyAdminBookingCustomerIdentity(oHostelModel, oUser);

                this.closeBusyDialog();
                this._closeAdminBookingDialog();
                this.getOwnerComponent().getRouter().navTo("RouteBooking");
            } catch (err) {
                this._clearAdminBookingHostelState();
                var sMsg = (err && err.responseJSON && err.responseJSON.message) ||
                    this.i18nModel.getText("adminBookingRegisterFailed");
                MessageBox.error(sMsg, { title: this.getView().getModel("i18n").getResourceBundle().getText("registrationFailed"), styleClass: "myUnifiedBtn" });
            } finally {
                this.closeBusyDialog();
            }
        },

        // Option B: Existing Customer — carry the selected HM_Login record
        // into booking on their behalf.
        _adminBookingBookNowExistingCustomer: function () {
            var oModel = this.getView().getModel("AdminBookingModel");
            var oEC = oModel.getProperty("/EC");
            if (!oEC || !oEC.UserID || !oEC.EmailID) {
                this._clearAdminBookingHostelState();
                this.byId("AB_id_EC_Email").setValueState("Error");
                MessageToast.show(this.i18nModel.getText("adminBookingSelectCustomerEmail"));
                return;
            }
            var oHostelModel = this._seedAdminBookingHostelModel();
            if (!oHostelModel) return;
            this._applyAdminBookingCustomerIdentity(oHostelModel, oEC);
            this._closeAdminBookingDialog();
            this.getOwnerComponent().getRouter().navTo("RouteBooking");
        },

        _closeAdminBookingDialog: function () {
            if (this._AdminBookingDialog) {
                this._AdminBookingDialog.close();
            }
        },

        onAdminBookingCancel: function () {
            this._clearAdminBookingHostelState();
            this._closeAdminBookingDialog();
        },

        onPressbugs:function(){
       var oLoginData = this.getOwnerComponent().getModel("LoginModel").getData();
       var oRaiseBugModel = this.getView().getModel("RaiseBugModel");

    // Set logged-in user details
    oRaiseBugModel.setProperty("/RaisedBy", oLoginData.UserName || "");
    oRaiseBugModel.setProperty("/Email", oLoginData.EmailID || "");
             if (!this._RaiseBugDialog) {

                sap.ui.core.Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.RaiseBug",
                    controller: this
                }).then(function (oDialog) {

                    this._RaiseBugDialog = oDialog;
                    this.getView().addDependent(oDialog);
                    oDialog.open();
                     this.byId("RB_id_comments").setVisible(false);


                    this._RaiseBugDialog.attachAfterClose(() => {
                 
                    this.RB_onCancelButtonPress();
                });

                }.bind(this));

            } else {
                this._RaiseBugDialog.open();
            }
        },
        RB_onCancelButtonPress:function(){
             const oView = this.getView();

    // 1️⃣ Clear model data
    const oBugModel = oView.getModel("RaiseBugModel");
    if (oBugModel) {
        oBugModel.setData({
            AppName: "",
            BugDescription: "",
            RaisedBy: "",
            Email: ""
        });
    }

    //  Clear uploaded images
    const oUploaderData = oView.getModel("UploaderData");
    if (oUploaderData) {
        oUploaderData.setProperty("/attachments", []);
    }

    // 3️⃣ Clear tokens
    const oTokenModel = oView.getModel("tokenModel");
    if (oTokenModel) {
        oTokenModel.setProperty("/tokens", []);
    }

    // 4️⃣ Reset ValueState
    const aFields = [
        "RB_id_appname",
        "RB_id_bugDescription",
        "RB_id_RaisedBy",
        "RB_id_Email"
    ];

    aFields.forEach(id => {
        const oControl = sap.ui.getCore().byId(oView.createId(id));
        if (oControl) {
            oControl.setValueState("None");
        }
    });

    // 5️⃣ Clear file uploader
    const oUploader = sap.ui.getCore().byId(oView.createId("RB_id_FileUploader1"));
    if (oUploader) {
        oUploader.clear();
    }

    // 6️⃣ Close dialog
    this._RaiseBugDialog.close();
        },

        // ─────────────────────────────────────────────────────────────────
        //  Reset Passwords (Admin / SuperAdmin credentials management)
        // ─────────────────────────────────────────────────────────────────
        onResetPasswordPress: function () {
            var sRole = this.getOwnerComponent().getModel("LoginModel")?.getProperty("/Role") || "";

            if (sRole !== "Admin" && sRole !== "SuperAdmin") {
                MessageToast.show(this.i18nModel.getText("resetPasswordAdminOnly"));
                return;
            }

            if (!this.getView().getModel("RPModel")) {
                this.getView().setModel(new JSONModel({
                    users: [],
                    statusOptions: [
                        { key: "Active", text: "Active" },
                        { key: "Inactive", text: "Inactive" }
                    ],
                    selectedEmail: "",
                    selected: null,
                    displayRole: "",
                    hasSelection: false,
                    passwordResetAllowed: false,
                    newStatus: "Active",
                    statusChanged: false,
                    password: "",
                    confirmPassword: ""
                }), "RPModel");
            }

            // Drop the previous user list before HM_LoginUser is read again below.
            this.getView().getModel("RPModel").setProperty("/users", []);

            if (!this._oResetPasswordDialog) {
                sap.ui.core.Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.ResetPassword",
                    controller: this
                }).then(function (oDialog) {
                    this._oResetPasswordDialog = oDialog;
                    this._applyRPContentHeight(oDialog);
                    this.getView().addDependent(oDialog);
                    this._applyRPEmailContainsFilter();
                    oDialog.open();
                    this._loadResetPasswordUsers();
                }.bind(this));
                return;
            }

            this._applyRPContentHeight(this._oResetPasswordDialog);
            this._applyRPEmailContainsFilter();
            this._oResetPasswordDialog.open();
            this._loadResetPasswordUsers();
        },

        // Bound the dialog content on small screens so it scrolls internally
        // and the footer stays attached; on larger screens let it size itself.
        _applyRPContentHeight: function (oDialog) {
            if (!oDialog) {
                return;
            }

            oDialog.setContentHeight(sap.ui.Device.system.phone ? "70%" : "");
        },

        // Case-insensitive "contains" filter on the Email combobox so a partial
        // term searches both the email (primary) and the name (secondary),
        // instead of UI5's default starts-with on the primary text only.
        _applyRPEmailContainsFilter: function () {
            var oEmailCombo = this.byId("RP_id_email");
            if (!oEmailCombo || !oEmailCombo.setFilterFunction) {
                return;
            }

            oEmailCombo.setFilterFunction(function (sTerm, oItem) {
                var sNeedle = String(sTerm || "").toLowerCase();
                var sEmail = String(oItem.getText() || "").toLowerCase();
                var sName = String(oItem.getAdditionalText() || "").toLowerCase();
                return sEmail.indexOf(sNeedle) !== -1 || sName.indexOf(sNeedle) !== -1;
            });
        },

        _loadResetPasswordUsers: async function () {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            this._showRPBusy();
            try {
                var oData = await this.ajaxReadWithJQuery("HM_LoginUser", {});
                var aRows = Array.isArray(oData.data) ? oData.data : (oData.data ? [oData.data] : []);

                // Keep one row per user and present them alphabetically.
                var oSeen = {};
                var aUsers = [];
                aRows.forEach(function (oRow) {
                    if (oRow && oRow.UserID && !oSeen[oRow.UserID]) {
                        oSeen[oRow.UserID] = true;
                        aUsers.push(oRow);
                    }
                });
                aUsers.sort(function (a, b) {
                    return String(a.UserName || a.EmailID || "").localeCompare(String(b.UserName || b.EmailID || ""));
                });

                oModel.setProperty("/users", aUsers);

                // Re-resolve the selected user so the details panel stays fresh
                // after a status change re-reads the list.
                var sSelectedEmail = oModel.getProperty("/selectedEmail");
                if (sSelectedEmail) {
                    var oFresh = aUsers.filter(function (oUser) {
                        return oUser.EmailID === sSelectedEmail;
                    })[0];

                    if (oFresh) {
                        oModel.setProperty("/selected", oFresh);
                        oModel.setProperty("/hasSelection", true);
                        oModel.setProperty("/newStatus", oFresh.Status || "Active");
                        oModel.setProperty("/statusChanged", false);
                        this._setRPStatusOptions(oFresh.Status);
                        this._applyRPDisplayRole();
                        this._updateRPPasswordResetAllowed();
                    } else {
                        oModel.setProperty("/selectedEmail", "");
                        this._clearRPSelection();
                    }
                }
            } catch (err) {
                MessageToast.show(err.message || err.responseText || this.i18nModel.getText("failed"));
            } finally {
                this._hideRPBusy();
            }
        },

        onRPEmailSelect: function (oEvent) {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            var oEmailCombo = oEvent.getSource();
            var oSelectedItem = oEvent.getParameter && oEvent.getParameter("selectedItem");

            // While typing, UI5 can fire selectionChange without a selected
            // item. Keep the typed text and only drop the previously selected
            // user; never reset /selectedEmail here because it is two-way bound
            // to the ComboBox selectedKey (resetting it wiped the typed letter).
            if (!oSelectedItem) {
                this._clearRPSelection();
                return;
            }

            if (!utils._LCstrictValidationComboBox(oEmailCombo, "ID")) {
                this._clearRPSelection();
                return;
            }

            this._populateRPUserByEmail(oEmailCombo.getSelectedKey() || oEmailCombo.getValue() || "");
        },

        // Committed value (blur / Enter). Flags an error when the typed email
        // is not one of the available options, even if no item was selected.
        onRPEmailChange: function (oEvent) {
            var oEmailCombo = oEvent.getSource();

            if (!utils._LCstrictValidationComboBox(oEmailCombo, "ID")) {
                this._clearRPSelection();
                return;
            }

            this._populateRPUserByEmail(oEmailCombo.getSelectedKey() || oEmailCombo.getValue() || "");
        },

        _populateRPUserByEmail: function (sEmail) {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            oModel.setProperty("/selectedEmail", sEmail);

            var aUsers = oModel.getProperty("/users") || [];
            var oUser = aUsers.filter(function (oRow) {
                return oRow.EmailID === sEmail;
            })[0];

            if (!oUser) {
                this._clearRPSelection();
                return;
            }

            oModel.setProperty("/selected", oUser);
            oModel.setProperty("/hasSelection", true);
            oModel.setProperty("/newStatus", oUser.Status || "Active");
            oModel.setProperty("/statusChanged", false);
            this._setRPStatusOptions(oUser.Status);
            oModel.setProperty("/password", "");
            oModel.setProperty("/confirmPassword", "");
            this._resetRPPasswordState();

            // HM_LoginUser carries Type, so the display role resolves from the
            // already-loaded row without an extra backend call.
            this._applyRPDisplayRole();
            this._updateRPPasswordResetAllowed();
        },

        // Reference-counted busy dialog so nested opens (list refresh +
        // status/password updates) don't close the indicator early.
        _showRPBusy: function () {
            this._iRPBusyCount = (this._iRPBusyCount || 0) + 1;
            if (this._iRPBusyCount === 1) {
                this.getBusyDialog();
            }
        },

        _hideRPBusy: function () {
            this._iRPBusyCount = Math.max(0, (this._iRPBusyCount || 0) - 1);
            if (this._iRPBusyCount === 0) {
                this.closeBusyDialog();
            }
        },

        // The HM_LoginUser row carries the role and Type. When the role is
        // "Admin" but the record is a Vendor, present the role as "Vendor";
        // otherwise keep the role as-is.
        _applyRPDisplayRole: function () {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            var oSelected = oModel.getProperty("/selected");
            if (!oSelected) {
                oModel.setProperty("/displayRole", "");
                return;
            }

            var sRole = oSelected.Role || "";
            var sType = oSelected.Type || "";
            oModel.setProperty("/displayRole", (sRole === "Admin" && sType === "Vendor") ? "Vendor" : sRole);
        },

        // The status dropdown always offers Active/Inactive plus, when the
        // selected user's own status differs, that original status too.
        _setRPStatusOptions: function (sOriginalStatus) {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            var aStatuses = ["Active", "Inactive"];
            if (sOriginalStatus && aStatuses.indexOf(sOriginalStatus) < 0) {
                aStatuses.push(sOriginalStatus);
            }

            oModel.setProperty("/statusOptions", aStatuses.map(function (sStatus) {
                return {
                    key: sStatus,
                    text: sStatus
                };
            }));
        },

        // Passwords may only be reset for Active accounts. An Inactive user has
        // no usable credentials until reactivated, so both password fields and
        // the reset button stay locked out until the status is back to Active.
        _updateRPPasswordResetAllowed: function () {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return false;
            }

            var oSelected = oModel.getProperty("/selected");
            var bAllowed = !!oSelected && String(oSelected.Status || "") === "Active";

            oModel.setProperty("/passwordResetAllowed", bAllowed);

            if (!bAllowed) {
                oModel.setProperty("/password", "");
                oModel.setProperty("/confirmPassword", "");
                this._resetRPPasswordState();
            }

            return bAllowed;
        },

        onRPNewStatusChange: function (oEvent) {
            utils._LCstrictValidationComboBox(oEvent.getSource(), "ID");
            this._updateRPStatusChangedState(oEvent.getSource().getSelectedKey());
        },

        // The status dropdown only allows a meaningful update: the button stays
        // disabled while the chosen status equals the user's current status.
        _updateRPStatusChangedState: function (sSelectedStatus) {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return false;
            }

            var oSelected = oModel.getProperty("/selected");
            var sOriginal = (oSelected && oSelected.Status) || "";
            var sNew = (sSelectedStatus === undefined || sSelectedStatus === null)
                ? (oModel.getProperty("/newStatus") || "")
                : sSelectedStatus;

            var bChanged = !!oSelected && !!sNew && sNew !== sOriginal;
            oModel.setProperty("/statusChanged", bChanged);
            return bChanged;
        },

        _clearRPSelection: function () {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            oModel.setProperty("/selected", null);
            oModel.setProperty("/displayRole", "");
            oModel.setProperty("/hasSelection", false);
            oModel.setProperty("/passwordResetAllowed", false);
            oModel.setProperty("/newStatus", "Active");
            oModel.setProperty("/statusChanged", false);
            this._setRPStatusOptions(null);
            oModel.setProperty("/password", "");
            oModel.setProperty("/confirmPassword", "");
            this._resetRPPasswordState();
        },

        _resetRPPasswordState: function () {
            var oPwd = this.byId("RP_id_password");
            var oConfirm = this.byId("RP_id_confirmPassword");
            var oStrength = this.byId("RP_id_pwdStrength");

            if (oPwd) {
                oPwd.setValueState("None");
            }
            if (oConfirm) {
                oConfirm.setValueState("None");
                oConfirm.setValueStateText(this.i18nModel.getText("nopasswordmatch"));
            }
            if (oStrength) {
                oStrength.setText("");
                oStrength.removeStyleClass("pwdWeak");
                oStrength.removeStyleClass("pwdMedium");
                oStrength.removeStyleClass("pwdStrong");
                oStrength.addStyleClass("pwdMinFail");
            }
        },

        // Passwords cannot contain spaces: drop them as they are typed.
        _stripRPWhitespace: function (oInput, sPath) {
            if (!oInput) {
                return;
            }

            var sValue = oInput.getValue() || "";
            var sCleaned = sValue.replace(/\s/g, "");
            if (sValue !== sCleaned) {
                oInput.setValue(sCleaned);
            }

            var oModel = this.getView().getModel("RPModel");
            if (oModel) {
                oModel.setProperty(sPath, sCleaned);
            }
        },

        onRPPasswordLiveChange: function (oEvent) {
            this._stripRPWhitespace(oEvent.getSource(), "/password");
            utils._LCvalidatePassword(oEvent, this.byId("RP_id_pwdStrength"));
            this._validateRPConfirmMatch();
        },

        onRPPasswordChange: function (oEvent) {
            this._stripRPWhitespace(oEvent.getSource(), "/password");
            utils._LCvalidatePassword(oEvent, this.byId("RP_id_pwdStrength"));
            this._validateRPConfirmMatch();
        },

        onRPConfirmPasswordLiveChange: function (oEvent) {
            this._stripRPWhitespace(oEvent.getSource(), "/confirmPassword");
            this._validateRPConfirmMatch();
        },

        onRPConfirmPasswordChange: function (oEvent) {
            this._stripRPWhitespace(oEvent.getSource(), "/confirmPassword");
            this._validateRPConfirmMatch();
        },

        // Eye toggle on a password field (same behaviour as SignInSignup):
        // switch the field between Password/Text and swap the help icon.
        onRPTogglePasswordVisibility: function (oEvent) {
            var oInput = oEvent.getSource();

            // 1. Capture the value BEFORE the type change.
            var sValue = oInput.getValue();

            // 2. Toggle the type.
            var bIsPassword = oInput.getType() === "Password";
            oInput.setType(bIsPassword ? "Text" : "Password");

            // 3. Toggle the icon.
            oInput.setValueHelpIconSrc(bIsPassword ? "sap-icon://hide" : "sap-icon://show");

            // 4. Restore the value after the re-render.
            oInput.setValue(sValue);
        },

        // Reads the values straight from the controls: liveChange fires before
        // the two-way binding writes /password and /confirmPassword, so using
        // the model here would compare stale values.
        _validateRPConfirmMatch: function () {
            var oPwd = this.byId("RP_id_password");
            var oConfirm = this.byId("RP_id_confirmPassword");
            if (!oConfirm) {
                return true;
            }

            var sPwd = (oPwd ? oPwd.getValue() : "").trim();
            var sConfirm = (oConfirm.getValue() || "").trim();

            if (!sConfirm || sPwd === sConfirm) {
                oConfirm.setValueState("None");
                return true;
            }

            oConfirm.setValueState("Error");
            oConfirm.setValueStateText(this.i18nModel.getText("nopasswordmatch"));
            return false;
        },

        onRPUpdateStatusPress: async function () {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            var oEmailCombo = this.byId("RP_id_email");
            var oStatusCombo = this.byId("RP_id_newStatus");

            if (!utils._LCstrictValidationComboBox(oEmailCombo, "ID")) {
                MessageToast.show(this.i18nModel.getText("resetPasswordSelectUser"));
                return;
            }

            var oSelected = oModel.getProperty("/selected");
            if (!oSelected || !oSelected.UserID) {
                MessageToast.show(this.i18nModel.getText("resetPasswordSelectUser"));
                return;
            }

            if (!utils._LCstrictValidationComboBox(oStatusCombo, "ID")) {
                MessageToast.show(this.i18nModel.getText("resetPasswordStatusRequired"));
                return;
            }

            var sNewStatus = oModel.getProperty("/newStatus") || oStatusCombo.getSelectedKey() || "";

            // No-op updates are blocked: the chosen status must differ from the
            // user's current status for the button to be enabled.
            if (!this._updateRPStatusChangedState(sNewStatus)) {
                MessageToast.show(this.i18nModel.getText("resetPasswordStatusUnchanged"));
                return;
            }

            this._showRPBusy();
            try {
                // HM_LoginUser now carries EmailID/Role/Type, so the payload is
                // built straight from the selected row (no extra HM_Login read).
                // Saving the account as Inactive always clears the stored password,
                // matching the self-deactivation flow. Any other status change
                // leaves the credentials untouched.
                var oPayloadData = {
                    UserName: oSelected.UserName || "",
                    EmailID: oSelected.EmailID || "",
                    Role: oSelected.Role || "",
                    Type: oSelected.Type || "",
                    Status: sNewStatus
                };
                if (sNewStatus === "Inactive") {
                    oPayloadData.Password = "";
                }

                // Only Customer accounts (Role and Type both "Customer") being
                // saved as Inactive clear the profile document fields.
                if (sNewStatus === "Inactive" && oSelected.Role === "Customer" && oSelected.Type === "Customer") {
                    oPayloadData.FileName = "";
                    oPayloadData.FileType = "";
                    oPayloadData.FileContent = "";
                }

                await this.ajaxUpdateWithJQuery("HM_ActiveDeactive", {
                    data: oPayloadData,
                    filters: {
                        UserID: oSelected.UserID
                    }
                });

                MessageToast.show(this.i18nModel.getText("resetPasswordUpdateStatusSuccess"));
                if (oStatusCombo) {
                    oStatusCombo.setValueState("None");
                }

                await this._loadResetPasswordUsers();
            } catch (err) {
                MessageToast.show(err.message || err.responseText || this.i18nModel.getText("failed"));
            } finally {
                this._hideRPBusy();
            }
        },
           TileV_onpresscustomerSubscription: function () {
       
                this.getOwnerComponent().getRouter().navTo("RouteSubscription", {
                sPath: "ApplySubscription",
                from:"UpgardeSubscription"
            });

        },

        TileV_onpressManagePackages: function () {
            this.getRouter().navTo("RouteManagePackages");
        },
        TileV_onpressSubscriptionHistory: function () {
            this.getRouter().navTo("RouteSubscriptionHistoryDetails");
        },

        TileV_onpresscustomerSubscriptionInvoice: function () {
            this.getRouter().navTo("RouteSubscriptionInvoice");
        },

        onRPResetPasswordPress: async function () {
            var oModel = this.getView().getModel("RPModel");
            if (!oModel) {
                return;
            }

            var oEmailCombo = this.byId("RP_id_email");
            if (!utils._LCstrictValidationComboBox(oEmailCombo, "ID")) {
                MessageToast.show(this.i18nModel.getText("resetPasswordSelectUser"));
                return;
            }

            var oSelected = oModel.getProperty("/selected");
            if (!oSelected || !oSelected.UserID) {
                MessageToast.show(this.i18nModel.getText("resetPasswordSelectUser"));
                return;
            }

            // Only Active accounts may have their password reset. Inactive users
            // must be reactivated first, so the whole section stays blocked.
            if (!this._updateRPPasswordResetAllowed()) {
                MessageToast.show(this.i18nModel.getText("resetPasswordActiveOnly"));
                return;
            }

            var oPwd = this.byId("RP_id_password");
            var oConfirm = this.byId("RP_id_confirmPassword");
            var sPassword = ((oPwd ? oPwd.getValue() : "") || (oModel.getProperty("/password") || "")).trim();
            var sConfirm = ((oConfirm ? oConfirm.getValue() : "") || (oModel.getProperty("/confirmPassword") || "")).trim();

            if (!sPassword) {
                if (oPwd) {
                    // Keep the error state (red border); the strength text below
                    // already explains the requirement, so no valueStateText.
                    oPwd.setValueStateText("");
                    oPwd.setValueState("Error");
                }
                MessageToast.show(this.i18nModel.getText("passwordRequired"));
                return;
            }

            if (!utils._LCvalidatePassword(oPwd, this.byId("RP_id_pwdStrength"))) {
                MessageToast.show(this.i18nModel.getText("mustContainUppercaseLowercaseNumberSpecialCharacter"));
                return;
            }

            if (sPassword !== sConfirm) {
                this._validateRPConfirmMatch();
                MessageToast.show(this.i18nModel.getText("nopasswordmatch"));
                return;
            }

            this._showRPBusy();
            try {
                await this.ajaxUpdateWithJQuery("HM_Login", {
                    data: {
                        Password: btoa(sPassword)
                    },
                    filters: {
                        UserID: oSelected.UserID
                    }
                });

                MessageToast.show(this.i18nModel.getText("resetPasswordSuccess"));
                oModel.setProperty("/password", "");
                oModel.setProperty("/confirmPassword", "");
                this._resetRPPasswordState();
            } catch (err) {
                MessageToast.show(err.message || err.responseText || this.i18nModel.getText("failed"));
            } finally {
                this._hideRPBusy();
            }
        },

        onRPCancel: function () {
            if (this._oResetPasswordDialog) {
                this._oResetPasswordDialog.close();
            }
        },

        onRPAfterClose: function () {
            var oModel = this.getView().getModel("RPModel");

            this._clearRPSelection();
            this._iRPBusyCount = 0;

            // Reset the model so every bound field starts empty next time.
            if (oModel) {
                oModel.setProperty("/selectedEmail", "");
                oModel.setProperty("/newStatus", "");
                oModel.setProperty("/password", "");
                oModel.setProperty("/confirmPassword", "");
            }

            // Also clear the controls' values and error states explicitly
            // (a bound selectedKey can keep the displayed text).
            var oEmail = this.byId("RP_id_email");
            if (oEmail) {
                oEmail.setSelectedKey("");
                oEmail.setValue("");
                oEmail.setValueState("None");
            }

            var oStatus = this.byId("RP_id_newStatus");
            if (oStatus) {
                oStatus.setSelectedKey("");
                oStatus.setValue("");
                oStatus.setValueState("None");
            }

            var oPwd = this.byId("RP_id_password");
            if (oPwd) {
                oPwd.setValue("");
                oPwd.setValueState("None");
                oPwd.setType("Password");
                oPwd.setValueHelpIconSrc("sap-icon://show");
            }

            var oConfirm = this.byId("RP_id_confirmPassword");
            if (oConfirm) {
                oConfirm.setValue("");
                oConfirm.setValueState("None");
                oConfirm.setType("Password");
                oConfirm.setValueHelpIconSrc("sap-icon://show");
            }
        },

        onTileFooterAccRendered: function () {
            if (window._tpftAccordionInitialized) {
                return;
            }

            window._tpftAccordionInitialized = true;

            document.addEventListener("click", function (oEvent) {
                var oToggle = oEvent.target.closest(".tpft-acc-toggle");
                var oBtn = oToggle || oEvent.target.closest(".tpft-acc-btn");

                if (!oBtn) {
                    return;
                }

                if (window.matchMedia("(min-width: 1100px)").matches) {
                    return;
                }

                var oSection = oBtn.closest(".tpft-section");

                if (!oSection) {
                    return;
                }

                oEvent.preventDefault();

                var bOpen = !oSection.classList.contains("tpft-open");

                oSection.classList.toggle("tpft-open", bOpen);

                oBtn.setAttribute("aria-expanded", String(bOpen));
            });
        },

        onTileFooterNfAccRendered: function () {
            this.onTileFooterAccRendered();
        },

        onTileFooterLogoPress: function (oEvent) {
            var oImage = oEvent.getSource();
            var oCustomData = oImage.getCustomData() || [];
            var sUrl = null;

            oCustomData.forEach(function (oData) {
                if (oData.getKey() === "url") {
                    sUrl = oData.getValue();
                }
            });

            if (sUrl) {
                window.open(sUrl, "_blank", "noopener,noreferrer");
            }
        },

        onTileFooterLanguageChange: function (oEvent) {
            this._applyTileFooterLanguage(oEvent.getSource().getSelectedKey());
        },

        _applyTileFooterLanguage: function (sLocale) {
            if (["en", "kn", "hi"].indexOf(sLocale) === -1) {
                return;
            }

            sap.ui.getCore().getConfiguration().setLanguage(sLocale);
            localStorage.setItem("selectedLanguage", sLocale);

            var oResourceModel = new sap.ui.model.resource.ResourceModel({
                bundleName: "sap.ui.com.project1.i18n.i18n",
                bundleLocale: sLocale
            });

            this.getView().setModel(oResourceModel, "i18n");
            this.getView().getModel("i18n").refresh(true);

            var oLanguageModel = this.getView().getModel("langageModel");
            if (oLanguageModel) {
                oLanguageModel.setProperty("/key", sLocale);
            } else {
                this.getView().setModel(new JSONModel({ key: sLocale }), "langageModel");
            }
        },

        onAdminUsermanualPress: function () {
        this.getOwnerComponent()
        .getRouter()
        .navTo("RouteNewManual");
},
onLanguagePress: function (oEvent) {
    if (!this._oLanguagePopover) {
        this._oLanguagePopover = new sap.m.Popover({
            title: this.getView().getModel("i18n").getResourceBundle().getText("Choose Language"),
            placement: sap.m.PlacementType.Top,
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

    var oSource = oEvent.getSource();

    if (sap.ui.Device.system.phone) {
        this._oLanguageOverflowToolbar = oSource.getParent();
        this._oLanguagePopover.openBy(oSource);
        return;
    }

    this._oLanguagePopover.openBy(oSource);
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
            var oResourceModel = new sap.ui.model.resource.ResourceModel({
        bundleName: "sap.ui.com.project1.i18n.i18n",
        bundleLocale: sLocale
    });

    // Set new model on view
    this.getView().setModel(oResourceModel, "i18n");

    // Refresh bindings
    this.getView().getModel("i18n").refresh(true);
    }

         

    if (this._oLanguagePopover) {
        this._oLanguagePopover.close();
    }

    if (this._oLanguageOverflowToolbar) {
        var oOverflowPopover = this._oLanguageOverflowToolbar.getAggregation("_popover");

        if (oOverflowPopover) {
            oOverflowPopover.close();
        }

        this._oLanguageOverflowToolbar = null;
    }
},


    })
})
