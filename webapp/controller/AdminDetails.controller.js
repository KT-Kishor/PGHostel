sap.ui.define([
    "./BaseController",
    "../model/formatter",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "../utils/validation",
    "sap/m/MessageToast",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/Filter",

], function (BaseController, Formatter, JSONModel, MessageBox, utils, MessageToast, FilterOperator, Filter) {
    "use strict";
    const $C = (id) => this.getView().byId(id);

    return BaseController.extend("sap.ui.com.project1.controller.AdminDetails", {
        Formatter: Formatter,
        onInit: function () {
            this.getView().setModel(new JSONModel({
                mode: "CREATE"
            }), "viewModel");
            this._mMemberDocumentCache = {};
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
            this.getOwnerComponent().getRouter().getRoute("RouteAdminDetails").attachMatched(this._onRouteMatched, this);
        },
        fnDateComparator: function (a, b) {
            if (!a && !b) return 0;
            if (!a) return -1;
            if (!b) return 1;

            // Helper to parse DD/MM/YYYY into JS Date (Year, Month - 1, Day)
            var parseDate = function (dateStr) {
                if (dateStr instanceof Date) return dateStr;
                var parts = dateStr.split("/");
                return new Date(parts[2], parts[1] - 1, parts[0]);
            };

            var dateA = parseDate(a);
            var dateB = parseDate(b);

            return dateA - dateB; // Sorts properly by Year -> Month -> Day
        },

        _onRouteMatched: async function (oEvent) {
            if (performance.navigation && performance.navigation.type === 1) {
                var oRouter = sap.ui.core.UIComponent.getRouterFor(this);
                oRouter.navTo("RouteHostel", {}, true);
            }
                var oModel = this.getOwnerComponent().getModel("TileVisibility");

                 this.getView().setModel(oModel, "TileVisibility");
            this.call = false
            this._fromRoute = oEvent.getParameter("arguments").from;
            this._bFromDashboard = String(this._fromRoute || "").indexOf("Dashboard") === 0;
            this._sDashboardOrigin = this._bFromDashboard && String(this._fromRoute).indexOf("|") > -1
                ? (String(this._fromRoute).split("|")[1] || "Tilepage")
                : "Tilepage";
            this._ViewDatePickersReadOnly(["Ad_id_editStartDate", "editEndDate", "AD_id_Date"], this.getView());
            this.i18nModel = this.getView().getModel("i18n").getResourceBundle();
            var model = new JSONModel(this.getOwnerComponent().getModel("LoginModel").getData());
            this.getView().setModel(model, "LoginModel");
            await this.getOwnerComponent().getModel("RateType").dataLoaded();

            var oRateTypeModel = this.getView().getModel("RateType");
            this._aOriginalRateTypes = JSON.parse(JSON.stringify(oRateTypeModel.getData()));

            const oUserModel = sap.ui.getCore().getModel("LoginModel");
            if (oUserModel) {
                this._oLoggedInUser = oUserModel.getData();
            } else {
                this._oLoggedInUser = {}; // fallback
            }

            this.Code = ""
            var model = new JSONModel({
                FacilityName: "",
                UnitText: "",
                Price: "",
                Currency: "",
                StartDate: "",
                EndDate: "",
                TotalDays: "",
                CouponCode: "",
                CouponDiscount: ""

            });
            this.getView().setModel(model, "edit")

            var model1 = new JSONModel({

            });
            this.getView().setModel(model1, "HostelModel")

            this.getView().setModel(new JSONModel({
                Amount: "",
                PaymentType: "UPI",
                PaymentDate: new Date()
            }), "PaymentModel");

            var model = new JSONModel({
                StartDate: "",
                EndDate: "",
                UnitText: "daily", // daily | monthly | yearly
                TotalMonths: 1,
                TotalYears: 1,
                BedTypeName: "",
                OriginalCouponCode: "",
                OriginalCouponDiscount: 0
            });
            this.getView().setModel(model, "Bookingmodel");
            this.flag = false

            var model = new JSONModel({
                visible: false,
                GSt: false,
                IsCouponApplied: false,
                showCancelButton: false
            });
            this.getView().setModel(model, "VisibleModel")
            this._sLoggedUserID = "";
            this.getView().setModel(new sap.ui.model.json.JSONModel({
                editable: true,
            }), "visiablityPlay");

            var sPath = oEvent.getParameter("arguments").sPath;
            this.decodedPath = atob(decodeURIComponent(sPath));
            var xPath = oEvent.getParameter("arguments").xPath;
            var PBranchCode = oEvent.getParameter("arguments").BranchCode;

            this.MemberID = xPath
            this.valuestate()
            this.getBusyDialog()

            await this.OnRoom(PBranchCode);

            await this.AD_onSearch("true")
            var oCustomerData = this.getView().getModel("CustomerData").getData();
            var VisibleModel = this.getView().getModel("VisibleModel")
            if (this._oLoggedInUser.Role === "Customer") {
                const bookingDate = new Date(oCustomerData.BookingDate);
                const now = new Date();

                let diffHours = (now - bookingDate) / (1000 * 60 * 60);

                if (diffHours > 24) {
                    // hide cancel button
                    VisibleModel.setProperty("/showCancelButton", true);
                } else {
                    // show cancel button
                    VisibleModel.setProperty("/showCancelButton", false);
                }
            }
            const oFilter = {
                BookingID: oCustomerData.BookingID
            };

            const oResult = await this.ajaxReadWithJQuery("HM_Deposit", oFilter);

            const oDeposit = oResult.commentData && oResult.commentData.length
                ? oResult.commentData[0]
                : {};

            this.getView().setModel(
                new JSONModel(oResult.commentData[0]),
                "DepositModel"
            );

            // this.getView().setModel(oDepositModel, "DepositModel");

            this.getView().setModel(new JSONModel({
                isOtpSelected: false,
                isPasswordSelected: true,
                authFlow: "signin", // [signin, forgot, otp, reset]
                isOtpBoxVisible: false,
                isOTPAllowed: false
            }), "LoginViewModel");

            const vm = this.getView().getModel("LoginViewModel");

            // Add only your required properties (safe, isolated)
            // vm.setProperty("/loginMode", "password");   // "password" or "otp"
            vm.setProperty("/showOTPField", false); // show OTP input box only after Send OTP success
            vm.setProperty("/isOtpEntered", false);
            this.getView().setModel(new JSONModel({
                isEditMode: false
            }), "saveModel");

            vm.setProperty("/canResendOTP", true);
            vm.setProperty("/otpTimer", 0);
            vm.setProperty("/otpButtonText", "Send OTP");
            this.getView().setModel(new JSONModel({
                fullname: "",
                Email: "",
                Mobileno: "",
                password: "",
                comfirmpass: "",
                minDate: new Date(2000, 0, 1)
            }), "LoginMode");

            var oFooterBar = this.byId("idFooterBar");
            if (oFooterBar) {
                oFooterBar.invalidate();
            }

        },
        onPressBookingHistory: function () {
               var sBookingID = this.getView()
        .getModel("CustomerData")
        .getProperty("/BookingID");
            this.getOwnerComponent().getRouter().navTo("RouteBookingHistory",{
                sPath:encodeURIComponent(sBookingID),
                BranchCode:this.getView().getModel("CustomerData").getProperty("/BranchCode")
            });
        },

        valuestate: function () {
            this.getView().byId("Ad_id_RoomType").setValueState("None")
            this.getView().byId("idPaymentMethod1").setValueState("None")
            this.getView().byId("Ad_id_editStartDate").setValueState("None")
            this.getView().byId("editEndDate").setValueState("None")
            // this.getView().byId("AD_id_CustomerName").setValueState("None")
            // this.getView().byId("AD_id_Date").setValueState("None")
            // this.getView().byId("Ad_id_gender").setValueState("None")
            // this.getView().byId("Ad_id_CustomerEmail").setValueState("None")
            // this.getView().byId("CC_id_Country").setValueState("None")
            // this.getView().byId("CC_id_State").setValueState("None")
            // this.getView().byId("CC_id_City").setValueState("None")
            // this.getView().byId("CD_ID_idPhone").setValueState("None")
        },

        OnRoom: function (PBranchCode) {
            return new Promise((resolve, reject) => {
                this.ajaxReadWithJQuery("HM_Rooms", {BranchCode : PBranchCode})
                    .then(oData => {
                        var aRooms = Array.isArray(oData.commentData) ? oData.commentData : [oData.commentData];
                        this.getView().setModel(new JSONModel(aRooms), "Availablebeds");
                        resolve();
                    })
                    .catch(reject);
            });
        },

        getBranchHotelData: function (filter) {
            return new Promise((resolve, reject) => {
                this.ajaxReadWithJQuery("getBranchHotelData", filter)
                    .then(oData => {
                        this.getView().setModel(new JSONModel(oData), "Beddetails");
                        resolve();
                    })
                    .catch(reject);
            });
        },

        Coupon: function () {
            var oCustomerData = this.getView().getModel("CustomerData").getData();
            const filter = {
                BranchCode:oCustomerData.BranchCode,
                CouponCode: oCustomerData.CouponCode || "",
                Status: "Active"
            };
            this.ajaxReadWithJQuery("HM_Coupon", filter).then((oData) => {
                var aCoupon = Array.isArray(oData.data) ? oData.data : [oData.data];
                var model = new sap.ui.model.json.JSONModel(aCoupon);
                this.getView().setModel(model, "CouponModel")

            });
        },

onChekout: function () {
    var data = this.getView().getModel("CustomerData").getData();

    sap.m.MessageBox.confirm(
       this.i18nModel.getText("VerfifyCheckout"),
        {
            actions: [
                sap.m.MessageBox.Action.OK,
                sap.m.MessageBox.Action.CANCEL
            ],
            emphasizedAction: sap.m.MessageBox.Action.OK,
            styleClass: "myUnifiedBtn",

            onClose: function (oAction) {

                if (oAction !== sap.m.MessageBox.Action.OK) {
                    return;
                }

                if (!this.CK_Dialog) {
                    var oView = this.getView();

                    this.CK_Dialog = sap.ui.xmlfragment(
                        "sap.ui.com.project1.fragment.Checkout",
                        this
                    );

                    oView.addDependent(this.CK_Dialog);
                }

                sap.ui.getCore()
                    .byId("Ck_id_editStartDate")
                    .setValue(data.StartDate);

                sap.ui.getCore()
                    .byId("Ck_id_editEndDate")
                    .setValue(data.EndDate);

                this._FragmentDatePickersReadOnly([
                    "Ck_id_editEndDate"
                ]);

                this.CK_Dialog.open();

            }.bind(this)
        }
    );
}
,

        Ck_onCancelButtonPress: function () {
            this.CK_Dialog.close();
        },

        Ck_onsavebuttonpress: async function () {
            // Get edited data from Bookingmodel
            var oBookingData = this.getView().getModel("Bookingmodel").getData();

            // Update CustomerData model with edited dates
            var oCustomerModel = this.getView().getModel("CustomerData").getData();

            this.getBusyDialog();

            // const pdfBase64 = await this.onGeneratePDF("Completed");

            // Refresh model to update UI bindings

            var Payload = {
                "Booking": [{
                    "StartDate": oBookingData.StartDate.split('/').reverse().join('-'),
                    "EndDate": oBookingData.EndDate.split('/').reverse().join('-'),
                    "Status": "Completed",
                    "CustomerName": oCustomerModel.CustomerName,
                    "CustomerEmail": oCustomerModel.CustomerEmail,
                    "BookingID": oCustomerModel.BookingID,
                    "RoomNo": oCustomerModel.RoomNo,
                    "Currency": oCustomerModel.Currency
                }]
            };

            var payload2 = {
                "Area": oCustomerModel.BranchName || "",
                "PropertySTD": oCustomerModel.PropertySTD || "",
                "PropertyMobileNo": oCustomerModel.PropertyMobileNo || "",
                "PropertyEmail": oCustomerModel.PropertyEmail || "",
                "PropertyType": oCustomerModel.PropertyType || "",
                "LoginName": this.getOwnerComponent().getModel("LoginModel").getData().UserName || "",
            };

            // Merge both
            var finalPayload = {
                ...Payload,
                ...payload2
            };

            await this.ajaxUpdateWithJQuery("HM_Customer", {
                data: [finalPayload],
                filters: {
                    BookingID: oCustomerModel.BookingID
                }
            }).then(() => {
                sap.m.MessageToast.show(this.i18nModel.getText("customerCompletedsuccessfully"))
            });

            // Refresh models
            this.AD_onSearch("false");

            // Close dialog
            this.CK_Dialog.close();
        },

        applyCountryStateCityFilters: async function () {
            const oModel = this.getView().getModel("CustomerData");
            const oCountryCB = this.byId("CC_id_Country");
            const oStateCB = this.byId("CC_id_State");
            const oSourceCB = this.byId("CC_id_City");

            const sCountry = oModel.getProperty("/Country");
            const sState = oModel.getProperty("/State");
            const sSource = oModel.getProperty("/City");

            oStateCB.getBinding("items")?.filter([]);
            oSourceCB.getBinding("items")?.filter([]);

            if (sCountry) {
                const aCountryData = this.getOwnerComponent().getModel("CountryModel").getData();
                const oCountryObj = aCountryData.find(c => c.countryName === sCountry);

                if (oCountryObj) {
                    const sCountryCode = oCountryObj.code;

                    oStateCB.getBinding("items")?.filter([
                        new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
                    ]);

                    if (sState) {
                        const aFilters = [
                            new sap.ui.model.Filter("stateName", sap.ui.model.FilterOperator.EQ, sState),
                            new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
                        ];
                        oSourceCB.getBinding("items")?.filter(aFilters);
                    }
                }
            }

            oCountryCB.setValue(sCountry || "");
            oStateCB.setValue(sState || "");
            oSourceCB.setValue(sSource || "");
        },

        Facilitysearch: async function (sBranchCode, Deposit) {

            const oData = await this.ajaxReadWithJQuery("HM_ExtraFacilities", {
                BranchCode: sBranchCode
            });

            const aFacilities = Array.isArray(oData.data.data) ?
                oData.data.data : [oData.data.data];

            let aFilteredFacilities = aFacilities;

            // If extrabed <= 0 → remove Extra Bed
            if (Deposit && Deposit.ExtraBed <= 0) {
                aFilteredFacilities = aFacilities.filter(function (oItem) {
                    return oItem.Type !== "Extra Bed";
                });
            }

            const oModel = new sap.ui.model.json.JSONModel(aFilteredFacilities);
            this.getView().setModel(oModel, "Facilities");

            return aFilteredFacilities;
        },

        onNavBack: function () {
            var oViewModel = this.getView().getModel("VisibleModel");
            var bIsEditMode = oViewModel && oViewModel.getProperty("/visible");

            // Ask confirmation only in edit mode
            if (bIsEditMode) {
                this.showConfirmationDialog(
                    this.i18nModel.getText("ConfirmActionTitle"),
                    this.i18nModel.getText("backConfirmation"),

                    function () {
                        oViewModel.setProperty("/Edit", false);
                        this.getView().getModel("VisibleModel").setProperty("/visible", true);

                        if (this._bFromDashboard) {
                            this.getOwnerComponent().getRouter().navTo("RouteDashboard", {
                                from: this._sDashboardOrigin
                            });
                        } else {
                            const oLoginModel = this.getView().getModel("LoginModel");
                            const sRole = oLoginModel?.getProperty("/Role") || "";
                            const sEmpID = oLoginModel?.getProperty("/EmployeeID") || "";

                            if (sRole === "Customer") {
                                this._sLoggedUserID = sEmpID;
                                const oUIModel = this.getOwnerComponent().getModel("UIModel");
                                oUIModel.setProperty("/isLoggedIn", true);
                                this.getOwnerComponent().getRouter().navTo("RouteManageProfile");
                            } else if (
                                sRole === "Admin" ||
                                sRole === "Branch Manager" ||
                                sRole === "Front Office Employee" ||
                                sRole === "SuperAdmin"
                            ) {
                                this.getOwnerComponent().getRouter().navTo("RouteAdmin", {
                                    sPath: "DetailsPage"
                                });
                            } else {
                                this.getOwnerComponent().getRouter().navTo("RouteHostel");
                            }

                            this.getView().getModel("CustomerData").setData({});
                        }

                    }.bind(this)
                );

            } else {
                // Direct navigation when not in edit mode
                if (this._bFromDashboard) {

                    this.getOwnerComponent().getRouter().navTo("RouteDashboard", {
                        from: this._sDashboardOrigin
                    });

                } else {

                    const oLoginModel = this.getView().getModel("LoginModel");
                    const sRole = oLoginModel?.getProperty("/Role") || "";
                    const sEmpID = oLoginModel?.getProperty("/EmployeeID") || "";

                    if (sRole === "Customer") {
                        this._sLoggedUserID = sEmpID;

                        const oUIModel = this.getOwnerComponent().getModel("UIModel");
                        oUIModel.setProperty("/isLoggedIn", true);

                        this.getOwnerComponent().getRouter().navTo("RouteManageProfile");

                    } else if (
                        sRole === "Admin" ||
                        sRole === "Branch Manager" ||
                        sRole === "Front Office Employee" ||
                        sRole === "SuperAdmin"
                    ) {
                        this.getOwnerComponent().getRouter().navTo("RouteAdmin", {
                            sPath: "DetailsPage"
                        });

                    } else {

                        this.getOwnerComponent().getRouter().navTo("RouteHostel");
                    }

                    this.getView().getModel("CustomerData").setData({});
                }

                this.getView().getModel("VisibleModel").setProperty("/visible", true);
            }
        },

        onHome: function () {
            const oUser = this._oLoggedInUser;
            const oUIModel = this.getOwnerComponent().getModel("UIModel");

            if (oUser && oUser.UserID) {
                oUIModel.setProperty("/isLoggedIn", true);
            } else {
                oUIModel.setProperty("/isLoggedIn", false);
            }
            var oRouter = this.getOwnerComponent().getRouter()
            oRouter.navTo("RouteHostel")
        },

        AD_onSearch: async function (flag) {
            try {
                this.getBusyDialog()
                const filter = {
                    BookingID: this.decodedPath
                };
                const response = await this.ajaxReadWithJQuery("HM_Customer", filter);
                const oCustomer = response?.Customers || response?.value?.[0] || {};

                const filterData = {
                    BranchCode: oCustomer.Bookings?.[0]?.BranchCode,
                    BranchID: oCustomer.Bookings?.[0]?.BranchCode
                };
                if (flag === "true") {
                    await this.getBranchHotelData(filterData)
                }
                var abeds = this.getView().getModel("Beddetails").getData().HM_BedType
                var aPayment = this.getView().getModel("Beddetails").getData().HM_Payment
                var aBranch = this.getView().getModel("Beddetails").getData().HM_Branch
                this.aBranch = this.getView().getModel("Beddetails").getData().HM_Branch



                var Paymentpaid = aPayment
                    .filter(item => item.BookingID === oCustomer.BookingID && item.Used !== "Y")
                    .reduce((sum, item) => sum + Number(item.Amount || 0), 0);

                var RefundPaymentpaid = aPayment
                    .filter(item => item.BookingID === oCustomer.BookingID && item.Used === "Y")
                    .reduce((sum, item) => sum + Number(item.Amount || 0), 0);


                var bedname = oCustomer.Bookings?.[0]?.BedType.replace(/\s*-\s*(AC|NON-AC)$/i, "").trim()
                var acname = oCustomer.Bookings?.[0]?.BedType.includes("NON-AC") ? "NON-AC" : "AC"


                var Deposit = abeds.find((item) => {
                    if (item.Name === bedname && item.BranchCode === oCustomer.Bookings?.[0]?.BranchCode &&
                        item.ACType === acname) {
                        return item.Deposit
                    }
                })

                var Branch = aBranch.find((item) => {
                    return item.BranchID === oCustomer.Bookings?.[0]?.BranchCode
                })

                const oCustomerData = {
                    CustomerName: oCustomer.CustomerName,
                    Gender: oCustomer.Gender,
                    MobileNo: oCustomer.MobileNo,
                    DateOfBirth: this.Formatter.DateFormat(oCustomer.DateOfBirth),
                    UserID: oCustomer.UserID,
                    CustomerEmail: oCustomer.CustomerEmail,
                    Country: oCustomer.Country,
                    State: oCustomer.State,
                    City: oCustomer.City,
                    STDCode: oCustomer.STDCode || "",
                    Salutation: oCustomer.Salutation || "Mr.",
                    Address: oCustomer.PermanentAddress,
                    ExtraBed:Deposit.ExtraBed,
                    // RentPrice: oCustomer.Bookings?.[0]?.RentPrice || 0,
                    // OrginalRentPrice: oCustomer.Bookings?.[0]?.RoomPrice || 0,
                    BedType: oCustomer.Bookings?.[0]?.BedType || "",
                    BookingDate: new Date(oCustomer.Bookings?.[0]?.BookingDate || ""),
                    PropertyType: oCustomer.Bookings?.[0]?.PropertyType,
                    BookingID: oCustomer.Bookings?.[0]?.BookingID || "",
                    BranchCode: oCustomer.Bookings?.[0]?.BranchCode || "",
                    NoOfPersons: oCustomer.Bookings?.[0]?.NoOfPersons || "",
                    PaymentType: oCustomer.Bookings?.[0]?.PaymentType || "",
                    Status: oCustomer.Bookings?.[0]?.Status || "",
                    Person: oCustomer.Bookings?.[0]?.NoOfPersons || "",
                    RoomNo: oCustomer.Bookings?.[0]?.RoomNo || "",
                    Currency: oCustomer.Bookings?.[0]?.Currency || "",
                    Discount: oCustomer.Bookings?.[0]?.Discount || "",
                    CouponCode: oCustomer.Bookings?.[0]?.CouponCode || "",
                    OriginalCouponCode: oCustomer.Bookings?.[0]?.CouponCode || "",
                    OriginalCouponDiscount: oCustomer.Bookings?.[0]?.Discount || 0,
                    Deposit: Deposit.Deposit || "0.00",
                    PaymentPaid: Paymentpaid || "0.00",
                    RefundPaymentpaid: RefundPaymentpaid || "0.00",
                    StartDate: this.Formatter.DateFormat(oCustomer.Bookings?.[0]?.StartDate || ""),
                    minStartDate: new Date(oCustomer.Bookings?.[0]?.StartDate || ""),
                    GSTType: Branch.Type || "",
                    GSTValue: Branch.Value || "",
                    orgGSTValue: Branch.Value || "",
                    GSTIN: Branch.GSTIN || "",
                    BranchName: Branch.Name || "",
                    PropertySTD: Branch.STD || "",
                    PropertyMobileNo: Branch.Contact || "",
                    PropertyEmail: Branch.EmailID || "",
                    GSTNumber: oCustomer.Bookings?.[0]?.CustomerGSTIN || "",
                    MemberID: oCustomer.Bookings?.[0]?.MemberID || "",
                    EndDate: this.Formatter.DateFormat(oCustomer.Bookings?.[0]?.EndDate || ""),
                    minEndDate: new Date(oCustomer.Bookings?.[0]?.EndDate || ""),
                    GSTLabel: oCustomer.Bookings?.[0]?.GST || "",
                    AllSelectedFacilities: oCustomer.FacilityItems || [],
                    AllMembers: oCustomer.Members || [],
                    Documents: oCustomer.Documents || [],
                    CustomerGSTIN: oCustomer.Bookings?.[0]?.CustomerGSTIN,
                    CustCompanyName: oCustomer.Bookings?.[0]?.CustCompanyName,
                    CustCompanyAddress: oCustomer.Bookings?.[0]?.CustCompanyAddress
                };
                const AllMembers = oCustomer.Members;
                const primaryMemberID = (oCustomer.Bookings?.[0]?.MemberID || "")
                    .split(",")[0]
                    .trim();

                const primaryMemberIDs = (oCustomer.Bookings?.[0]?.MemberID || "")
                    .split(",")
                    .map(id => id.trim())
                    .filter(Boolean);


                const filteredMembers = AllMembers.filter(member =>
                    primaryMemberIDs.includes(member.MemberID)
                );
             const Docs = oCustomer.Documents || [];

const aDocs = 
     Docs.filter(item =>
        item.DocumentType?.includes("Aadhaar Card") ||
        item.DocumentType?.includes("Driving License") ||
        item.DocumentType?.includes("Pan Card") ||
        item.DocumentType?.includes("Passport")        
    )


const Documents = filteredMembers.flatMap(member => {
    const memberDocs = aDocs.filter(
        doc => doc.MemberID === member.MemberID
    );

    const bIsPrimary = member.MemberID.trim() === primaryMemberID;
    const bSelf = String(member.Relation || "").trim().toLowerCase() === "self";
    const sMemberSTDCode = bSelf ? (oCustomerData.STDCode || member.STDCode || "") : (member.STDCode || "");
    const sMemberMobileNo = bSelf ? (oCustomerData.MobileNo || member.MobileNo || "") : (member.MobileNo || "");
    const sMemberAddress = bSelf ? (oCustomerData.Address || member.Address || "") : (member.Address || "");

    if (memberDocs.length > 0) {
        return memberDocs.map(doc => ({
            ...doc,
            MemberName: member.Name,
            DateOfBirth: this.Formatter.formatAgeFromDOBOrAge(member.DateOfBirth),
            Relation: member.Relation,
            Salutation: member.Salutation,
            Gender: member.Gender,
            STDCode: sMemberSTDCode,
            MobileNo: sMemberMobileNo,
            Address: sMemberAddress,
            IsPrimary: bIsPrimary
        }));
    }

    return [{
        MemberID: member.MemberID,
        MemberName: member.Name,
        DateOfBirth: member.DateOfBirth,
        Relation: member.Relation,
        Salutation: member.Salutation,
        Gender: member.Gender,
        STDCode: sMemberSTDCode,
        MobileNo: sMemberMobileNo,
        Address: sMemberAddress,
        DocumentID: "",
        DocumentName: "",
        FileName: "",
        FileUrl: "",
        IsPrimary: bIsPrimary
    }];
});

                // Final result object
                const oData = {
                    AllMembers: AllMembers,
                    Documents: Documents
                };
                oCustomerData.Documents = oData.Documents
                this._originalDocuments = JSON.parse(
                    JSON.stringify(oData.Documents || [])
                );

                this._originalFacilityItems = JSON.parse(
                    JSON.stringify(oCustomer.FacilityItems || [])
                );



                let sDate = this.Formatter.DateFormat(oCustomer.Bookings?.[0]?.BookingDate || "");

                if (sDate) {
                    let parts = sDate.split("/");
                    let oDate = new Date(parts[2], parts[1] - 1, parts[0]);
                    oCustomer.BookingDate = oDate;
                }
                this.byId("Ad_id_editStartDate").setMinDate(oCustomer.BookingDate)
                this.byId("editEndDate").setMinDate(oCustomer.BookingDate)
                // Prepare for calculation
                const aPersons = [{
                    FullName: oCustomer.CustomerName,
                    Facilities: {
                        SelectedFacilities: oCustomer.FacilityItems || []
                    }
                }];

                // Calculate totals
                var sBranchCode = oCustomer.Bookings?.[0]?.BranchCode
                var BedType = oCustomer.Bookings?.[0]?.BedType
                var PaymentType = oCustomer.Bookings?.[0]?.PaymentType

                var aAllRooms = this.getView().getModel("Availablebeds").getData();

                // Filter by BranchCode
                var aFilteredRooms = aAllRooms.filter(function (room) {
                    return room.BranchCode === sBranchCode;
                });

                // Set the filtered rooms to Availablebeds model if you want
                this.getView().getModel("Availablebeds").setData(aFilteredRooms);

                // Now filter by BedTypeName for Availablebedprice
                var RoomBedprice = aFilteredRooms.filter(function (item) {
                    return item.BedTypeName === BedType;
                });

                oCustomerData.NoOfPersons = RoomBedprice[0].NoofPerson

                // Set to new model
                var oModel = new sap.ui.model.json.JSONModel(RoomBedprice);
                this.getView().setModel(oModel, "Availablebedprice");

                var Availablebedprice = this.getView().getModel("Availablebedprice").getData()

                let roomRentPrice = 0;

                if (PaymentType === "Per Month") {
                    roomRentPrice = Availablebedprice[0].MonthPrice;
                    oCustomerData.OrginalRentPrice = Availablebedprice[0].MonthPrice;

                } else if (PaymentType === "Per Day") {
                    roomRentPrice = Availablebedprice[0].Price;
                    oCustomerData.OrginalRentPrice = Availablebedprice[0].Price;

                } else if (PaymentType === "Per Year") {
                    roomRentPrice = Availablebedprice[0].YearPrice;
                    oCustomerData.OrginalRentPrice = Availablebedprice[0].YearPrice;

                }

                let Duration = 0;
                let DurationUnit = "";

                const sStartDateRaw = oCustomer.Bookings?.[0]?.StartDate;
                const sEndDateRaw = oCustomer.Bookings?.[0]?.EndDate;

                if (sStartDateRaw && sEndDateRaw) {

                    const start = new Date(sStartDateRaw);
                    const end = new Date(sEndDateRaw);

                    const paymentType = (oCustomer.Bookings?.[0]?.PaymentType || "").toLowerCase();

                    // Difference in milliseconds
                    const diffMs = end - start;

                    if (paymentType === "per day") {
                        Duration = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                        DurationUnit = Duration === 1 ? "Day" : "Days";

                    } else if (paymentType === "per month") {
                        const years = end.getFullYear() - start.getFullYear();
                        const months = end.getMonth() - start.getMonth();

                        let totalMonths = years * 12 + months;

                        // If there are remaining days, count them as an additional month
                        // if (end.getDate() > start.getDate()) {
                        //     totalMonths++;
                        // }

                        Duration = totalMonths;
                        DurationUnit = Duration === 1 ? "Month" : "Months";
                    } else if (paymentType === "per year") {
                        let years = end.getFullYear() - start.getFullYear();

                        // If end month > start month OR same month and end day >= start day, add 1
                        // if (
                        //     end.getMonth() > start.getMonth() ||
                        //     (end.getMonth() === start.getMonth() && end.getDate() >= start.getDate())
                        // ) {
                        //     years += 1;
                        // }

                        Duration = years;
                        DurationUnit = Duration === 1 ? "Year" : "Years";
                    }
                }
                oCustomerData.RentPrice = Duration * roomRentPrice;
                this.RentPrice = Duration * roomRentPrice;

                oCustomerData.Discount = oCustomer.Bookings?.[0]?.Discount || "0.00";

                // Add duration to model
                oCustomerData.Duration = Duration;
                oCustomerData.DurationUnit = DurationUnit;
                var sBranchCode = oCustomer.Bookings?.[0]?.BranchCode
                if (flag === "true") {
                    await this.Facilitysearch(sBranchCode, Deposit)
                }
                const totals = this.calculateTotals(aPersons, oCustomerData.RentPrice, sBranchCode, oCustomerData.Discount, oCustomer, Branch);
                if (totals) {
                    Object.assign(oCustomerData, totals);
                }
                oCustomerData.DueAmount = oCustomerData.GrandTotal - oCustomerData.PaymentPaid + Number(oCustomerData.RefundPaymentpaid);
                const oCustomerModel = new sap.ui.model.json.JSONModel(oCustomerData);

                this.getView().setModel(oCustomerModel, "CustomerData");

                // Now it is available here:
                // Set model
            } catch (err) {
                sap.m.MessageToast.show(err.message || err.responseText);
            } finally {
                this.closeBusyDialog()
            }
        },

        calculateTotals: function (aPersons, roomRentPrice, sBranchCode, Discount, oCustomer, Branch) {
            var Facilitiesdata = this.getView().getModel("Facilities").getData()

            let totalFacilityPricePerDay = 0;
            let otherFacilitiesTotal = 0;
            let aAllFacilities = [];

            aPersons.forEach((oPerson, iIndex) => {

                const aFacilities = oPerson.Facilities?.SelectedFacilities || [];

                aFacilities.forEach((f) => {

                    var FacilityBasicprice = Facilitiesdata.find((item) => {
                        return item.FacilityName === f.FacilityName && item.BranchCode === sBranchCode
                    })
                    if (f.UnitText === "Per Day") {
                        FacilityBasicprice = FacilityBasicprice.PerDayPrice
                    } else if (f.UnitText === "Per Month") {
                        FacilityBasicprice = FacilityBasicprice.PerMonthPrice
                    } else if (f.UnitText === "Per Year") {
                        FacilityBasicprice = FacilityBasicprice.PerYearPrice
                    } else if (f.UnitText === "Per Hour") {
                        FacilityBasicprice = FacilityBasicprice.PerHourPrice
                    } else if (f.UnitText === "Unit Price" || f.UnitText === "Package Price") {
                        FacilityBasicprice = FacilityBasicprice.UnitPrice !== "0" ? FacilityBasicprice.UnitPrice : FacilityBasicprice.MinimumPrice

                    }


                    const fPrice = parseFloat(f.FacilitiPrice || 0);

                    const unit = f.UnitText;

                    let fTotal = 0;

                    // Facility specific dates
                    const facStart = new Date(f.StartDate);
                    const facEnd = new Date(f.EndDate);

                    if (!facStart || !facEnd) {
                        console.warn("Missing dates for facility:", f);
                        return;
                    }

                    // Calculate Days
                    facStart.setHours(0, 0, 0, 0);
                    facEnd.setHours(0, 0, 0, 0);
                    const dayDiff = facEnd - facStart;
                    let days = 0;
                    if (unit === "Per Day" || unit === "Per Hour") {
                        days = dayDiff / (1000 * 60 * 60 * 24); // inclusive
                    } else {
                        days = dayDiff / (1000 * 60 * 60 * 24); // for months/years we don't use days
                    }


                    // if (days <= 0) {
                    //     console.warn("Invalid facility date range:", f);
                    //     return;
                    // } 

                    // Calculate Months
                    let months =
                        (facEnd.getFullYear() - facStart.getFullYear()) * 12 +
                        (facEnd.getMonth() - facStart.getMonth());

                    // if (facEnd.getDate() >= facStart.getDate()) {
                    //     months += 1;
                    // }

                    const totalMonths = Math.max(months, 1);


                    // Calculate Years
                    const years = Math.floor(months / 12);
                    const totalYears = Math.max(years, 1);

                    // Apply Billing Logic
                    if (unit === "Per Day") {
                        fTotal = fPrice;
                        totalFacilityPricePerDay += fPrice;

                    } else if (unit === "Per Month") {
                        f.TotalHour = totalMonths;
                        fTotal = fPrice;
                        otherFacilitiesTotal += fTotal;

                    } else if (unit === "Per Year") {
                        f.TotalHour = totalYears;
                        fTotal = fPrice;
                        otherFacilitiesTotal += fTotal;
                    } else if (unit === "Per Hour") {
                        const totalHours = f.TotalHour || 0;
                        fTotal = fPrice;
                        otherFacilitiesTotal += fTotal;
                    } else if (unit === "Unit Price" || unit === "Package Price") {
                        fTotal = fPrice;
                        otherFacilitiesTotal += fTotal;
                    }

                    // Store final facility record
                    aAllFacilities.push({
                        PersonName: oPerson.FullName || `Person ${iIndex + 1}`,
                        FacilityName: f.FacilityName,
                        FacilityID: f.FacilityID,
                        MinimumQty: f.MinimumQty,
                        MinimumPrice: f.MinimumPrice,
                        UnitText: unit,
                        Price: FacilityBasicprice,
                        StartDate: this.Formatter.DateFormat(f.StartDate),
                        EndDate: this.Formatter.DateFormat(f.EndDate),
                        TotalDays: days,
                        TotalMonths: totalMonths,
                        TotalYears: totalYears,
                        TotalAmount: fTotal,
                        FacilityChargeType: f.FacilityChargeType,
                        MemberName: f.MemberName,
                        MemberID: f.MemberID,
                        TotalHour: f.TotalHour,
                        quantity: f.Quantity,
                        packagequantity: f.UnitText === "Package Price" && f.FacilityChargeType === "DAILY" ? (Number(f.Quantity) * days) : f.Quantity,
                        SelectionMode: f.SelectionMode,
                        Image: f.Image,
                        Currency: f.Currency,
                        EndTime: f.EndTime,
                        StartTime: f.StartTime,
                        CouponCode: f.CouponCode || "",
                        CouponDiscount: f.CouponDiscount || "0.00"
                    });

                });
            });

            const FacilityPrice = totalFacilityPricePerDay + otherFacilitiesTotal;
            this.FacilityPrice = totalFacilityPricePerDay + otherFacilitiesTotal;

            let DiscountAmount = Discount || 0;
            const SubTotal = FacilityPrice + roomRentPrice - Number(DiscountAmount);

            let SGST = 0;
            let CGST = 0;
            let IGST = 0;
            let grandTotal = 0;
            if (Branch.Type === "IGST") {
                IGST = SubTotal * Branch.Value / 100;
                grandTotal = SubTotal + IGST;

            } else {
                SGST = SubTotal * Branch.Value / 100;
                CGST = SubTotal * Branch.Value / 100;
                grandTotal = SubTotal + SGST + CGST;

            }
            this.grandTotal = grandTotal;

            // Attach facility price to each entry
            aAllFacilities = aAllFacilities.map(item => ({
                ...item,
                FacilityPrice: FacilityPrice
            }));

            return {
                FacilityPrice: FacilityPrice,
                TotalFacilityPrice: FacilityPrice,
                GrandTotal: grandTotal,
                SGST: SGST,
                CGST: CGST,
                IGST: IGST,
                SubTotal: SubTotal,
                AllSelectedFacilities: aAllFacilities
            };
        },

        _parseDate: function (sDate) {
            const aParts = sDate.split("/");
            return new Date(aParts[2], aParts[1] - 1, aParts[0]);
        },

        Ad_onPressEdit: async function () {
            const oView = this.getView();
            const oVisibilityModel = oView.getModel("visiablityPlay");
            const bEditMode = oVisibilityModel.getProperty("/editable");
            const oCustomerData = oView.getModel("CustomerData").getData();

            if (!bEditMode) {
                // Switch to edit mode
                oVisibilityModel.setProperty("/editable", true);
            } else {
                // Save (update)
                try {
                    this.getBusyDialog()

                    // Construct payload for update
                    const oPayload = {
                        CustomerName: oCustomerData.CustomerName,
                        Gender: oCustomerData.Gender,
                        MobileNo: oCustomerData.MobileNo,
                        CustomerEmail: oCustomerData.CustomerEmail,
                        Country: oCustomerData.Country,
                        State: oCustomerData.State,
                        City: oCustomerData.City,
                        Bookings: [{
                            BedType: oCustomerData.BedType,
                            RentPrice: oCustomerData.RentPrice,
                            PaymentType: oCustomerData.PaymentType,
                            NoOfPersons: oCustomerData.Person,
                            StartDate: this._formatDateForAPI(oCustomerData.StartDate),
                            EndDate: this._formatDateForAPI(oCustomerData.EndDate)
                        }]
                    };

                    // Use your common AJAX update helper
                    await this.ajaxUpdateWithJQuery("HM_Customer", oPayload);
                    sap.m.MessageToast.show(this.i18nModel.getText("customerDetailsUpdatedSuccessfully"));

                    // Switch back to view mode
                    oVisibilityModel.setProperty("/editable", false);
                } catch (err) {
                    sap.m.MessageBox.error("Failed to Update Data: " + (err.message || err.responseText));
                } finally {
                    this.closeBusyDialog()
                }
            }
        },

        onAddFacilityDetails: function () {
            this.edit = true
            var data = this.getView().getModel("Bookingmodel").getData()
            this._editIndex = undefined;
            this.byId("Ad_id_idFacilityRoomTableDetails").removeSelections()
            if (!this.HM_Dialog) {
                var oView = this.getView();
                this.HM_Dialog = sap.ui.xmlfragment("sap.ui.com.project1.fragment.Admin_Edit", this);
                oView.addDependent(this.HM_Dialog);
            }
            this.HM_Dialog.open();
            sap.ui.getCore().byId("ID_editCouponCode").setShowValueHelp(false);
            this.getView().getModel("edit").setData({
                FacilityName: "",
                UnitText: "",
                Price: "",
                Currency: "",
                StartDate: "",
                EndDate: "",
                TotalDays: "",
                TotalMonths: "",
                TotalYears: "",
                NewStartDate: "",
                NewEndDate: ""
            });
            sap.ui.getCore().byId("idUnitType").setVisible(false).setValueState("None")
            sap.ui.getCore().byId("editStartTime").setVisible(false).setValueState("None")
            sap.ui.getCore().byId("editEndTime").setVisible(false).setValueState("None")
            sap.ui.getCore().byId("editHours").setVisible(false)
            sap.ui.getCore().byId("editFacilityName").setValueState("None").setSelectedKey("")
            sap.ui.getCore().byId("editStartDate").setValueState("None").setEditable(true)
            sap.ui.getCore().byId("editEndDate").setValueState("None").setMinDate(new Date(data.StartDate.split("/").reverse().join("-")))
            sap.ui.getCore().byId("editquantity").setValueState("None")
            sap.ui.getCore().byId("editMembername").setVisible(false).setSelectedKey("").setValueState("None")

            sap.ui.getCore().byId("idMonthYearSelectFragment").setSelectedKey("1")
            this.getView().getModel("CustomerData").setProperty("/minStartDate", new Date(data.StartDate.split("/").reverse().join("-")));
            this.getView().getModel("CustomerData").setProperty("/minEndDate", new Date(data.EndDate.split("/").reverse().join("-")));

        },

        onEditDialogClose: function () {
            this.byId("Ad_id_idFacilityRoomTableDetails").removeSelections()
            this.iCount = 1;
            this.HM_Dialog.close();
        },

        onFacilityChange: function (oEvent) {

            utils._LCstrictValidationComboBox(oEvent.getSource(), "ID");
            sap.ui.getCore().byId("editquantity").setVisible(false)
            sap.ui.getCore().byId("id_Period").setVisible(false)

            var Data = this.getView().getModel("CustomerData").getData()

            var oUnitType = sap.ui.getCore().byId("idUnitType");
            sap.ui.getCore().byId("editPrice").setValue("");
            sap.ui.getCore().byId("FU_id_Currency").setSelectedKey("");
            sap.ui.getCore().byId("editMembername").setSelectedKey("")

            // 1. Selected Facility Key
            var sSelectedFacility = oEvent.getSource().getSelectedKey();

            // 2. Get Facilities Model
            var oFacilitiesModel = this.getView().getModel("Facilities");
            var aFacilities = oFacilitiesModel.getData();

            // 3. Get RateType Model
            // 4. Get selected facility data
            var oSelectedFacility = aFacilities.find(f => f.FacilityName === sSelectedFacility);
            this.SelectedFacility = aFacilities.find(f => f.FacilityName === sSelectedFacility);

            if (!oSelectedFacility) return;

            if (Data.AllMembers.length !== 0 && (oSelectedFacility.SelectionMode === "PERSON_QTY" || oSelectedFacility.SelectionMode === "PERSON")) {
                sap.ui.getCore().byId("editMembername").setVisible(true)
            } else {
                sap.ui.getCore().byId("editMembername").setVisible(false)
            }
            this.SelectionMode = oSelectedFacility.SelectionMode
            this.SelectionModeedit = oSelectedFacility.SelectionMode

            // 5. Get booking unitText
            this.getView().getModel("edit").setProperty("/UnitText", "")
            this.getView().getModel("edit").setProperty("/FacilityChargeType", oSelectedFacility.FacilityChargeType)

            var oBookingModel = this.getView().getModel("edit");
            var sUnitText = oBookingModel.getProperty("/UnitText") || this.byId("idPaymentMethod1").getSelectedKey(); // assuming the field is unitText
            var OrginalRentPrice = this.getView().getModel("CustomerData").getProperty("/OrginalRentPrice")
            var Bookingunit = this.getView().getModel("Bookingmodel").getProperty("/UnitText")

            if (OrginalRentPrice === "0.00") {
                sap.m.MessageToast.show(this.i18nModel.getText("diffBooking"));
                this.HM_Dialog.close();
                return;
            }

            // 6. Define allowed rate types based on booking unitText
            var aAllowedRateTypes = [];
            if (sUnitText === "Per Month" || sUnitText === "monthly") {
                aAllowedRateTypes = ["Per Month", "Per Day", "Per Hour"];
            } else if (sUnitText === "Per Day" || sUnitText === "daily") {
                aAllowedRateTypes = ["Per Day", "Per Hour"];
            } else if (sUnitText === "Per Hour") {
                aAllowedRateTypes = ["Per Hour"];
            } else if (sUnitText === "Package Price") {
                if (Bookingunit === "Per Month" || Bookingunit === "monthly") {
                    aAllowedRateTypes = ["Per Month", "Per Day", "Per Hour"];

                } else if (Bookingunit === "Per Day" || Bookingunit === "daily") {
                    aAllowedRateTypes = ["Per Day", "Per Hour"];
                } else if (Bookingunit === "Per Hour") {
                    aAllowedRateTypes = ["Per Hour"];
                }
            }
            else if (sUnitText === "Unit Price") {
                if (Bookingunit === "Per Month" || Bookingunit === "monthly") {
                    aAllowedRateTypes = ["Per Month", "Per Day", "Per Hour"];

                } else if (Bookingunit === "Per Day" || Bookingunit === "daily") {
                    aAllowedRateTypes = ["Per Day", "Per Hour"];
                } else if (Bookingunit === "Per Hour") {
                    aAllowedRateTypes = ["Per Hour"];
                }
            }
            else {
                aAllowedRateTypes = ["Per Day", "Per Month", "Per Year", "Per Hour"];
            }

            if (oSelectedFacility.SelectionMode === "PERSON_QTY") {
                aAllowedRateTypes = ["Unit Price"];
                sap.ui.getCore().byId("idUnitType").setVisible(false).setSelectedKey("")
                sap.ui.getCore().byId("editquantity").setEditable(false)

                if(oSelectedFacility.FacilityChargeType==="Entire Booking"){
                    sap.ui.getCore().byId("editEndDate").setEditable(false)
                }else{
                    sap.ui.getCore().byId("editEndDate").setEditable(true)

                }


                this.getView().getModel("edit").setProperty("/UnitText", "Unit Price")
                this.UnitTextChange()
            } else if (oSelectedFacility.SelectionMode === "QTY" && oSelectedFacility.UnitPrice !== "0") {
                aAllowedRateTypes = ["Unit Price"];
                sap.ui.getCore().byId("idUnitType").setVisible(true).setSelectedKey("")
                sap.ui.getCore().byId("editquantity").setEditable(true)
                sap.ui.getCore().byId("id_Period").setVisible(false)

                // this.getView().getModel("edit").setProperty("/UnitText", "Unit Price")
                // this.UnitTextChange()
            } else if (oSelectedFacility.SelectionMode === "QTY" && oSelectedFacility.UnitPrice === "0") {
                sap.ui.getCore().byId("idUnitType").setVisible(true).setSelectedKey("")
                sap.ui.getCore().byId("editquantity").setEditable(true)
                sap.ui.getCore().byId("id_Period").setVisible(false)
            } else {
                oUnitType.setSelectedKey("").setVisible(true);
                sap.ui.getCore().byId("editquantity").setEditable(true)
            }
            var _aOriginalRateTypes = [{
                "RateType": "Per Day"
            },
            {
                "RateType": "Per Hour"
            },
            {
                "RateType": "Per Month"
            },
            {
                "RateType": "Per Year"
            },
            {
                "RateType": "Unit Price"
            }
            ]
            // 7. Filter RateType based on facility price AND booking unitText
            var aFilteredRateTypes = _aOriginalRateTypes.filter(rt => {
                if (!aAllowedRateTypes.includes(rt.RateType)) {
                    return false;
                }
                if (rt.RateType === "Per Day") return Number(oSelectedFacility.PerDayPrice) !== 0;
                if (rt.RateType === "Per Month") return Number(oSelectedFacility.PerMonthPrice) !== 0;
                if (rt.RateType === "Per Year") return Number(oSelectedFacility.PerYearPrice) !== 0;
                if (rt.RateType === "Per Hour") return Number(oSelectedFacility.PerHourPrice) !== 0;
                if (rt.RateType === "Unit Price") return Number(oSelectedFacility.UnitPrice) !== 0 || Number(oSelectedFacility.MinimumPrice) !== 0;

                return true;
            });
            var oRateTypeModel = this.getView().getModel("RateType");

            // 8. Set filtered data back to RateType model
            oRateTypeModel.setData(aFilteredRateTypes);

            if(aFilteredRateTypes.length===0){
                    MessageBox.show(
                    "This facility is not available for the selected booking plan.",
                    {
                        icon: MessageBox.Icon.INFORMATION,
                        title: "Information",
                        actions: [MessageBox.Action.OK],
                        onClose: () => {
                            sap.ui.getCore().byId("editFacilityName").setSelectedKey("");
                        },
                        styleClass: "myUnifiedBtn"
                    }
                );
            }

            // 9. Show UnitType dropdown
        },

        onPeriodTypeSelect: function (oEvent) {
            var selectedKey = oEvent.getSource().getSelectedIndex();
            var Bookingdata = this.getView().getModel("Bookingmodel").getData();
            if (selectedKey === 1) {
                sap.ui.getCore().byId("editStartDate").setEditable(false).setValue(Bookingdata.StartDate)
                sap.ui.getCore().byId("editEndDate").setEditable(false).setValue(Bookingdata.EndDate)
                sap.ui.getCore().byId("editDays").setVisible(false)

            } else {
                sap.ui.getCore().byId("editStartDate").setEditable(true).setValue("")
                sap.ui.getCore().byId("editEndDate").setEditable(true).setValue("")
                sap.ui.getCore().byId("editDays").setVisible(true)
            }
        },

        onquantityInputChange: function (oEvent) {
            var editdata = this.getView().getModel("edit")
            var data = this.getView().getModel("Facilities").getData()
            var Sfacilityname = sap.ui.getCore().byId("editFacilityName").getValue() || editdata.getProperty("/FacilityName")
            var FPrice = data.find((item) => {
                return item.FacilityName === Sfacilityname
            })
            utils.onNumber(oEvent.getSource(), "ID");

            var value = sap.ui.getCore().byId("editquantity").getValue()

            var Total = value * FPrice.UnitPrice

            this.getView().getModel("edit").setProperty("/Price", Total)

        },

        onMemberNameChange: function (oEvent) {
            utils._LCstrictValidationComboBox(oEvent.getSource(), "ID");
            if (this.getView().getModel("edit").getProperty("/UnitText") === "Package Price" || this.getView().getModel("edit").getProperty("/UnitText") === "Unit Price") {
                this.getView().getModel("edit").setProperty("/UnitText", "Unit Price")
            }
        },

        UnitTextChange: function () {
            sap.ui.getCore().byId("idMonthYearSelectFragment").setVisible(false);

            var editdata = this.getView().getModel("edit")
            var data = this.getView().getModel("Facilities").getData()
            var Sfacilityname = sap.ui.getCore().byId("editFacilityName").getValue() || editdata.getProperty("/FacilityName")
            var SAdditionalText = sap.ui.getCore().byId("editFacilityName").getSelectedItem().getAdditionalText()

            var Duration = "Unit Price";

            var FPrice = data.find((item) => {
                return item.FacilityName === Sfacilityname && item.FacilityChargeType === SAdditionalText
            })
            editdata.setProperty("/Currency", FPrice.Currency)

            if (Duration === "Unit Price") {
                editdata.setProperty("/Price", FPrice.MinimumPrice)
                sap.ui.getCore().byId("editquantity").setVisible(true).setValue(FPrice.MinimumQty)
                if (FPrice.FacilityChargeType === "Daily") {
                    sap.ui.getCore().byId("id_Period").setVisible(true).setSelectedIndex(0)
                } else {
                    sap.ui.getCore().byId("id_Period").setVisible(true).setSelectedIndex(1)
                }

                var Bookingdata = this.getView().getModel("Bookingmodel").getData();
                if (FPrice.FacilityChargeType !== "Daily") {
                    sap.ui.getCore().byId("editStartDate").setEditable(false)
                    sap.ui.getCore().byId("editEndDate").setEditable(false)
                    var oEditModel = this.getView().getModel("edit");

                    oEditModel.setProperty("/StartDate", Bookingdata.StartDate);
                    oEditModel.setProperty("/EndDate", Bookingdata.EndDate);
                    oEditModel.refresh(true)
                    sap.ui.getCore().byId("editDays").setVisible(false)

                } else {
                    sap.ui.getCore().byId("editStartDate").setEditable(true).setValue("")
                    sap.ui.getCore().byId("editEndDate").setEditable(true).setValue("")
                    sap.ui.getCore().byId("editDays").setVisible(true)
                }
            }
        },
        onMemberNamehCange: function (oEvent) {

            utils._LCstrictValidationComboBox(oEvent.getSource(), "ID");
        },

        onUnitTextChange: function (oEvent, flag) {

            utils._LCstrictValidationComboBox(oEvent.getSource(), "ID");
            var editdata = this.getView().getModel("edit")
            var data = this.getView().getModel("Facilities").getData()
            var Sfacilityname = sap.ui.getCore().byId("editFacilityName").getValue() || editdata.getProperty("/FacilityName")

            // var Duration = sap.ui.getCore().byId("idUnitType")?.getSelectedKey();
            var Duration = editdata.getProperty("/UnitText")

            var FPrice = data.find((item) => {
                return item.FacilityName === Sfacilityname
            })
            editdata.setProperty("/Currency", FPrice.Currency)

            if (Duration === "Per Day") {
                editdata.setProperty("/Price", FPrice.PerDayPrice)
                sap.ui.getCore().byId("editEndDate").setValue("")

            }
            if (Duration === "Per Hour") {
                editdata.setProperty("/Price", FPrice.PerHourPrice)
                // sap.ui.getCore().byId("editStartTime").setVisible(true)
                // sap.ui.getCore().byId("editEndTime").setVisible(true)
                // sap.ui.getCore().byId("editHours").setVisible(true)
                editdata.setProperty("/UnitText", Duration)
                sap.ui.getCore().byId("editEndDate").setValue("")
            }
            if (Duration === "Per Month") {
                editdata.setProperty("/Price", FPrice.PerMonthPrice)
                sap.ui.getCore().byId("editEndDate").setEditable(false).setValue("")
                sap.ui.getCore().byId("idMonthYearSelectFragment").setVisible(true)
            }
            if (Duration === "Per Year") {
                editdata.setProperty("/Price", FPrice.PerYearPrice)
                sap.ui.getCore().byId("editEndDate").setEditable(false)
            }
            if (Duration === "Unit Price" && FPrice.SelectionMode === "PERSON_QTY") {
                editdata.setProperty("/Price", FPrice.MinimumPrice)
                sap.ui.getCore().byId("editquantity").setVisible(true).setValue(FPrice.MinimumQty)
                if (FPrice.FacilityChargeType === "Daily") {
                    sap.ui.getCore().byId("id_Period").setVisible(true).setSelectedIndex(0)
                } else {
                    sap.ui.getCore().byId("id_Period").setVisible(true).setSelectedIndex(1)
                }

                var Bookingdata = this.getView().getModel("Bookingmodel").getData();
                if (FPrice.FacilityChargeType !== "Daily") {
                    sap.ui.getCore().byId("editStartDate").setEditable(false)
                    sap.ui.getCore().byId("editEndDate").setEditable(false)
                    var oEditModel = this.getView().getModel("edit");

                    oEditModel.setProperty("/StartDate", Bookingdata.StartDate);
                    oEditModel.setProperty("/EndDate", Bookingdata.EndDate);
                    sap.ui.getCore().byId("editDays").setVisible(false)

                } else {
                    sap.ui.getCore().byId("editStartDate").setEditable(true).setValue("")
                    sap.ui.getCore().byId("editEndDate").setEditable(true).setValue("")
                    sap.ui.getCore().byId("editDays").setVisible(true)

                }

            } else if (FPrice.SelectionMode === "QTY" && FPrice.UnitPrice !== "0") {
                editdata.setProperty("/Price", FPrice.UnitPrice)

                sap.ui.getCore().byId("editquantity").setVisible(true).setValue("")
                sap.ui.getCore().byId("id_Period").setVisible(false)
                sap.ui.getCore().byId("editStartDate").setEditable(true).setValue("")
                sap.ui.getCore().byId("editEndDate").setEditable(true).setValue("")
                sap.ui.getCore().byId("editDays").setVisible(true)

            } else if (FPrice.SelectionMode === "QTY" && FPrice.UnitPrice === "0") {

                sap.ui.getCore().byId("editquantity").setVisible(true).setValue("")
                sap.ui.getCore().byId("id_Period").setVisible(false)
                sap.ui.getCore().byId("editStartDate").setEditable(true).setValue("")
                if (Duration !== "Per Month" && Duration !== "Per Year") {
                    sap.ui.getCore().byId("editEndDate").setEditable(true).setValue("")
                } else {
                    sap.ui.getCore().byId("editEndDate").setEditable(false).setValue("")
                }
                sap.ui.getCore().byId("editDays").setVisible(true)
            } else {
                sap.ui.getCore().byId("editquantity").setVisible(false)
                sap.ui.getCore().byId("id_Period").setVisible(false)
                sap.ui.getCore().byId("editStartDate").setEditable(true).setValue("")
                sap.ui.getCore().byId("editDays").setVisible(true)
            }
            // editdata.setProperty("/StartDate", "")
            // editdata.setProperty("/EndDate", "")

            editdata.setProperty("/TotalDays", "")
            editdata.setProperty("/CouponCode", "")
            editdata.setProperty("/CouponDiscount", "")
            sap.ui.getCore().byId("ID_editCouponCode").setShowValueHelp(false)
            sap.ui.getCore().byId("idMonthYearSelectFragment").setSelectedKey("1")
        },

        onEditDateChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            const oModel = this.getView().getModel("edit");
            let sUnit = oModel.getProperty("/UnitText") || "Unit Price";
            let sStartDate = oModel.getProperty("/StartDate"); // use let to allow reassignment
            let sEndDate = oModel.getProperty("/EndDate"); // use let
            var Bookingstartdate = this.getView().getModel("Bookingmodel").getProperty("/StartDate").includes("/") ? this.getView().getModel("Bookingmodel").getProperty("/StartDate").split("/").reverse().join("-") : this.getView().getModel("Bookingmodel").getProperty("/StartDate");

            if (sUnit === "Package Price") {
                sUnit = "Unit Price"
            }

            if (!sUnit || !sStartDate) return;

            const oSelect =
                this.byId("idMonthYearSelectFragment") ||
                sap.ui.getCore().byId(this.getView().createId("idMonthYearSelectFragment"));

            let iCount = 1;
            if (oSelect) {
                const sKey = oSelect.getSelectedKey();
                iCount = sKey ? Number(sKey) : 1;
            } else {
                iCount = this.iCount || 1;
            }

            if (!iCount || iCount <= 0) return;

            // Correct date conversion
            if (sStartDate.includes("/")) {
                sStartDate = sStartDate.split("/").reverse().join("-");

            }
            if (sEndDate.includes("/")) {
                sEndDate = sEndDate.split("/").reverse().join("-");
            }
            if (sStartDate !== "") {
                sap.ui.getCore().byId("editEndDate").setMinDate(new Date(sStartDate))

            }
            sap.ui.getCore().byId("editStartDate").setMinDate(new Date(Bookingstartdate))

            if (sEndDate &&sStartDate && sEndDate <= sStartDate && (sUnit !== "Per Month" && sUnit !== "Per Year" && sUnit !== "monthly" && sUnit !== "yearly")) {
                    sap.m.MessageToast.show(this.i18nModel.getText("Pleaseselectavaliddate"));
                    oModel.setProperty("/EndDate", "");
                    if (sUnit === "Unit Price") {
                        oModel.setProperty("/UnitText", sUnit);
                    }
                    return;
                }

    
            let oStart = new Date(sStartDate);
            let oEnd = sEndDate ? new Date(sEndDate) : null;

            let iDays = 0;


            if (sUnit === "Per Month" || sUnit === "monthly") {
const startDay = oStart.getDate();
const startMonth = oStart.getMonth();
const startYear = oStart.getFullYear();

const targetMonth = startMonth + iCount;
const targetYear = startYear;

// 1. Check if start date is the last day of its month
const startMonthLastDay = new Date(startYear, startMonth + 1, 0).getDate();
const isStartLastDay = (startDay === startMonthLastDay);

// 2. Get the last day of target month (JS auto-handles year roll over if targetMonth > 11)
const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();

// 3. Snap to target month's last day if start was on the last day; otherwise cap at target month's last day
const endDay = isStartLastDay ? lastDay : Math.min(startDay, lastDay);

oEnd = new Date(targetYear, targetMonth, endDay);

                

                 
              sEndDate=this.Formatter.formatDate(oEnd).split('/').reverse().join('-')



            } else if (sUnit === "Per Year" || sUnit === "yearly") {

                oEnd = new Date(oStart);
                oEnd.setFullYear(oEnd.getFullYear() + iCount);
                oEnd.setDate(oEnd.getDate())
             sEndDate=this.Formatter.formatDate(oEnd).split('/').reverse().join('-')


            } else if (sUnit === "Per Day" || sUnit === "daily" || sUnit === "Per Hour") {
                if (!oEnd) {
                    iDays = 1;
                } else if (oEnd && oEnd.getTime() <= oStart.getTime()) {
                    oModel.setProperty("/EndDate", "");

                    iDays = 1;
                    oModel.setProperty("/TotalDays", iDays);

                    return;
                } else if (oStart <= oEnd) {
                    iDays = Math.ceil((oEnd - oStart) / (1000 * 60 * 60 * 24));
                } else {
                    oEnd = null;
                    iDays = 0;
                }
            } else if (sUnit === "Unit Price") {
                if (oStart && oEnd) {
                    let iDays = Math.floor((oEnd - oStart) / (1000 * 60 * 60 * 24));

                    if (iDays >= 0) {
                        // valid case
                    } else {
                        iDays = 0; // or handle error
                    }
                } else {
                    iDays = 0; // when end date not selected
                }
                if (this.SelectionModeedit === "PERSON_QTY") {
                    oModel.setProperty("/UnitText", sUnit);
                    oModel.refresh(true);
                }
            }
            if (oEnd && iDays === 0) {
                oEnd.setHours(0, 0, 0, 0);
                oStart.setHours(0, 0, 0, 0);
                iDays = Math.floor((oEnd - oStart) / (1000 * 60 * 60 * 24));
            }
               
                if (sStartDate !== "" && sEndDate !== "") {
                if (sEndDate < sStartDate && (sUnit === "Per Month" || sUnit === "Per Year" || sUnit === "monthly" || sUnit === "yearly")) {
                    sap.m.MessageToast.show(this.i18nModel.getText("Pleaseselectavaliddate"));
                    oModel.setProperty("/EndDate", "");
                    if (sUnit === "Unit Price") {
                        oModel.setProperty("/UnitText", sUnit);
                    }
                    return;
                }
            }
            // Update model
            oModel.setProperty("/EndDate", oEnd ? this.Formatter.formatDate(this._formatDate(oEnd)) : "");
            oModel.setProperty("/TotalDays", iDays);
            oModel.setProperty("/CouponCode", "")
            oModel.setProperty("/CouponDiscount", "")
            sap.ui.getCore().byId("ID_editCouponCode").setShowValueHelp(false)
        },

        onMonthYearChange: function (oEvent) {
            const oModel = this.getView().getModel("edit");
            const iCount = Number(oEvent.getSource().getSelectedKey());

            this.iCount = iCount
            const sUnit = oModel.getProperty("/UnitText");
            const sStartDate = oModel.getProperty("/StartDate");

            if (!sStartDate) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseSelectStartDateFirst"));
                return;
            }

            // Convert start date
            let oStart;
            if (sStartDate.includes("/")) {
                const parts = sStartDate.split("/").reverse().join("-");

                oStart = new Date(parts);
            } else {
                // Already yyyy-mm-dd
                oStart = new Date(sStartDate);
            }
            let iDays = 0;

            const startDay = oStart.getDate();
            let oEnd;

            if (sUnit === "Per Month") {

                const startDay = oStart.getDate();
const startMonth = oStart.getMonth();
const startYear = oStart.getFullYear();

// Check if the original start date is the last day of its month
const startMonthLastDay = new Date(startYear, startMonth + 1, 0).getDate();
const isStartLastDay = (startDay === startMonthLastDay);

// Calculate raw month and adjust target year/month for roll-over (> 11)
const rawTargetMonth = startMonth + iCount;
const targetYear = startYear + Math.floor(rawTargetMonth / 12);
const targetMonth = (rawTargetMonth % 12 + 12) % 12;

// Last day of target month
const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();

// Use target last day if start was last day, otherwise cap at last day
const endDay = isStartLastDay ? lastDay : Math.min(startDay, lastDay);

oEnd = new Date(targetYear, targetMonth, endDay);

            } else if (sUnit === "Per Year") {

                const targetYear = oStart.getFullYear() + iCount;
                const targetMonth = oStart.getMonth();

                // Last day of target month (handles leap years)
                const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();

                // Use same day if available, otherwise last day
                const endDay = Math.min(startDay, lastDay);

                oEnd = new Date(targetYear, targetMonth, endDay);
            }
            if (oEnd && iDays === 0) {
                iDays = Math.floor((oEnd - oStart) / (1000 * 60 * 60 * 24));
            }

            // Format yyyy-MM-dd for DatePicker
            const sFormatted = this._formatDate(oEnd);

            oModel.setProperty("/EndDate", this.Formatter.formatDate(sFormatted));
            oModel.setProperty("/TotalDays", iDays);
            oModel.setProperty("/CouponCode", "")
            oModel.setProperty("/CouponDiscount", "")
            sap.ui.getCore().byId("ID_editCouponCode").setShowValueHelp(false)
        },

       onQuantityLiveChange: function (oEvent) {
    var oInput = oEvent.getSource();
    var sValue = oInput.getValue();

    if (parseFloat(sValue) > 10000) {
        oInput.setValue("");
        return;
    }

    utils._LCvalidateMandatoryField(oEvent);
},

        onEditFacilitySave: function () {
            var oCustomerModel = this.getView().getModel("CustomerData");
            var oCustomerData = oCustomerModel.getData();
            var oPayload = this.getView().getModel("edit").getData();
            var oFacilitiesModel = this.getView().getModel("Facilities");
            var aFacilities = oFacilitiesModel.getData();

            // 3. Get RateType Model
            // 4. Get selected facility data
            // var oSelectedFacility = aFacilities.find(f => f.FacilityName === sSelectedFacility);

            oPayload.CouponCode = oPayload.CouponCode ? oPayload.CouponCode : sap.ui.getCore().byId("ID_editCouponCode").getValue() || "";

            if (oPayload.UnitText === "Per Month") {
                var Month = sap.ui.getCore().byId("idMonthYearSelectFragment").getSelectedKey();
                oPayload.TotalHour = Month || "1";
            } else if (oPayload.UnitText === "Per Year") {
                var Month = sap.ui.getCore().byId("idMonthYearSelectFragment").getSelectedKey();
                oPayload.TotalHour = Month || "1";
            }

            if (oPayload.CouponCode) {
                var oModel = this.getView().getModel("CouponModel");
                var oCouponData = oModel && Array.isArray(oModel.getData()) ?
                    oModel.getData() : [];
                var oCoupon = oCouponData.find(c => c.CouponCode === oPayload.CouponCode);
                if (oPayload.UnitText === "Per Month") {
                    var subtotal = oPayload.Price * (oPayload.TotalUnits || 1)
                } else if (oPayload.UnitText === "Per Year") {
                    var subtotal = oPayload.Price * (oPayload.TotalUnits || 1)
                } else if (oPayload.UnitText === "Per Day") {
                    var subtotal = oPayload.Price * (oPayload.TotalDays || 1)
                } else if (oPayload.UnitText === "Per Hour") {
                    var subtotal = oPayload.Price * oPayload.TotalHour * oPayload.TotalDays
                }

                oCoupon.MinOrderValue = Number(oCoupon.MinOrderValue)
                if (oCoupon.MinOrderValue > subtotal) {
                    sap.m.MessageToast.show(this.i18nModel.getText("couponNotApplicable", [oCoupon.MinOrderValue]));
                    return;
                }
            }
            var oGroup = sap.ui.getCore().byId("id_Period");

            var selectionmode = this.SelectionMode || oPayload.SelectionMode;
            if (selectionmode === "PERSON_QTY") {
                if (
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("editFacilityName"), "ID") ||
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("editMembername"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editquantity"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editStartDate"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editEndDate"), "ID")
                ) {
                    sap.m.MessageToast.show(this.i18nModel.getText("mandatoryFieldsError"));
                    return;
                }
            } else if (oPayload.UnitText !== "Unit Price" &&
                oPayload.UnitText !== "" && oPayload.quantity !== "" && selectionmode !== "QTY") {

                if (
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("editFacilityName"), "ID") ||
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("idUnitType"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editStartDate"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editEndDate"), "ID")
                ) {
                    sap.m.MessageToast.show(this.i18nModel.getText("mandatoryFieldsError"));
                    return;
                }

            } else if ((selectionmode === "PERSON") && oCustomerData.AllMembers.length !== 0) {
                if (
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("editFacilityName"), "ID") ||
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("editMembername"), "ID") ||
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("idUnitType"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editStartDate"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editEndDate"), "ID")
                ) {
                    sap.m.MessageToast.show(this.i18nModel.getText("mandatoryFieldsError"));
                    return;
                }
            } else if ((selectionmode === "QTY") && oCustomerData.AllMembers.length !== 0) {
                if (
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("editFacilityName"), "ID") ||
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("idUnitType"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editquantity"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editStartDate"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editEndDate"), "ID")
                ) {
                    sap.m.MessageToast.show(this.i18nModel.getText("mandatoryFieldsError"));
                    return;
                }
            } else {

                if (
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("editFacilityName"), "ID") ||
                    !utils._LCstrictValidationComboBox(sap.ui.getCore().byId("idUnitType"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editStartDate"), "ID") ||
                    !utils._LCvalidateMandatoryField(sap.ui.getCore().byId("editEndDate"), "ID")
                ) {
                    sap.m.MessageToast.show(this.i18nModel.getText("mandatoryFieldsError"));
                    return;
                }

            }

            if (oPayload.UnitText === "Per Hour") {
                var oStartTime = sap.ui.getCore().byId("editStartTime");
                var oEndTime = sap.ui.getCore().byId("editEndTime");

                // Validate Start Time
                if (!utils._LCvalidateMandatoryField(oStartTime, "ID")) {
                    sap.m.MessageToast.show(this.i18nModel.getText("pleaseEnterStartTime"));
                    return;
                }

                // Validate End Time
                if (!utils._LCvalidateMandatoryField(oEndTime, "ID")) {
                    sap.m.MessageToast.show(this.i18nModel.getText("pleaseEnterEndTime"));
                    return;
                }

                // Get actual time values
                var sStartTime = oStartTime.getValue(); // assuming format HH:MM
                var sEndTime = oEndTime.getValue();

                // Convert to Date objects for comparison
                var start = new Date("1970-01-01T" + sStartTime + ":00");
                var end = new Date("1970-01-01T" + sEndTime + ":00");

                // Check if Start Time is greater than or equal to End Time
                if (start >= end) {
                    sap.m.MessageToast.show(this.i18nModel.getText("startTimeShouldbeLessthanEndTime"));
                    return;
                }
            }

            if (oCustomerData.minEndDate < new Date(this._parseDate(oPayload.EndDate))) {
                sap.m.MessageToast.show(this.i18nModel.getText("facilityEndDateExceedsBookingEndDate"));
                return;
            }

            if (oPayload.UnitText === "Per Month" || oPayload.UnitText === "Per Year") {
            var oStartDate = new Date(oPayload.StartDate.includes("/") ? oPayload.StartDate.split("/").reverse().join("-") : oPayload.StartDate);
var oBookingStartDate = new Date(oCustomerData.minStartDate);
var oBookingEndDate = new Date(oCustomerData.minEndDate);

oStartDate.setHours(0, 0, 0, 0);
oBookingStartDate.setHours(0, 0, 0, 0);
oBookingEndDate.setHours(0, 0, 0, 0);

var bookingStartDay = oBookingStartDate.getDate();
var selectedStartDay = oStartDate.getDate();

// Check if booking start date was the last day of its month
var bookingLastDay = new Date(oBookingStartDate.getFullYear(), oBookingStartDate.getMonth() + 1, 0).getDate();
var isBookingLastDay = (bookingStartDay === bookingLastDay);

// Check if selected start date is the last day of its month
var selectedLastDay = new Date(oStartDate.getFullYear(), oStartDate.getMonth() + 1, 0).getDate();
var isSelectedLastDay = (selectedStartDay === selectedLastDay);

// Valid if exact day matches OR both dates fall on the last day of their respective months
var isValidDay = (selectedStartDay === bookingStartDay) || (isBookingLastDay && isSelectedLastDay);

if (!isValidDay) {
    sap.m.MessageToast.show(this.i18nModel.getText("Pleaseselectthemonthlystartdatebasedonthebookingstartdate"));
    return;
}
            }

            if (oPayload.CouponDiscount === "" && oPayload.CouponCode) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseapplycouponcode"));
                return;
            }

            // Format Dates
            if (oPayload.StartDate.includes("-")) {
                oPayload.StartDate = this.Formatter.DateFormat(oPayload.StartDate);
            } else {
                oPayload.StartDate = oPayload.StartDate;
            }

            if (oPayload.EndDate.includes("-")) {
                oPayload.EndDate = this.Formatter.DateFormat(oPayload.EndDate);

            } else {

                oPayload.EndDate = oPayload.EndDate;
            }
            // BASE PRICE
            var basePrice = Number(oPayload.Price) || 0;
            var iDays = Number(oPayload.TotalDays) || 0;
            var iHours = Number(oPayload.TotalHour) || 0; // ← NEW for Per Hour
            var iquantity = Number(oPayload.quantity) || ""; // ← NEW for Per Hour

            var finalPrice = 0;
            const iCount = oPayload.TotalHour || 1;

            if(this.SelectedFacility.Type==="Extra Bed"){
               var Booking= this.getView().getModel("Bookingmodel").getData()
                var bedname = Booking ?.BedTypeName.replace(/\s*-\s*(AC|NON-AC)$/i, "").trim()
                var acname = Booking ?.BedTypeName.includes("NON-AC") ? "NON-AC" : "AC"

                var abeds=this.getView().getModel("Beddetails").getData().HM_BedType

                var pBed = abeds.find((item) => {
                    if (item.Name === bedname && item.BranchCode === oCustomerData?.BranchCode &&
                        item.ACType === acname) {
                        return item.ExtraBed
                    }
                })
                if(pBed.ExtraBed < Number(oPayload.quantity)){
                    MessageToast.show(`We have only ${pBed.ExtraBed} extra beds available.`);
                    return;
                }
                  oPayload.FacilityChargeType="Extra Bed"

            }

            // CALCULATE PRICE BASED ON UNIT
            if ((oPayload.UnitText === "Per Day" && oPayload.UnitText !== "Unit Price")) {
                finalPrice = iquantity !== "" ? basePrice * iDays * iquantity : basePrice * iDays;
            } else if ((oPayload.UnitText === "Per Month" && oPayload.UnitText !== "Unit Price")) {
                finalPrice = iquantity !== "" ? basePrice * iCount * iquantity : basePrice * iCount;
            } else if ((oPayload.UnitText === "Per Year" && oPayload.UnitText !== "Unit Price")) {
                finalPrice = iquantity !== "" ? basePrice * iCount * iquantity : basePrice * iCount;
            } else if ((oPayload.UnitText === "Per Hour" && oPayload.UnitText !== "Unit Price")) {
                finalPrice = iquantity !== "" ? basePrice * iHours * iDays * iquantity : basePrice * iHours * iDays;
            } else if (oPayload.UnitText === "Unit Price") {

                if (sap.ui.getCore().byId("id_Period").getSelectedIndex() === 0 && selectionmode === "PERSON_QTY") {
                    // if (this.SelectedFacility.MinimumQty && iquantity <= this.SelectedFacility.MinimumQty
                    //     && this.SelectedFacility.SelectionMode === "PERSON_QTY") {
                    //     if (iDays === 1) {
                    //         finalPrice = this.SelectedFacility.MinimumPrice
                    //     } else {
                    //         var DisDays = iDays - 1
                    //         finalPrice = Number(this.SelectedFacility.MinimumPrice) + (basePrice * DisDays * iquantity)
                    //     }
                    // } else if (this.SelectedFacility.SelectionMode === "PERSON_QTY" && iquantity > this.SelectedFacility.MinimumQty) {
                    //     var Disqty = iquantity - this.SelectedFacility.MinimumQty
                    //     finalPrice = Number(this.SelectedFacility.MinimumPrice) + (Disqty * basePrice * iDays)

                    // } else {
                    //     finalPrice = basePrice * iquantity * iDays;
                    // }
                    finalPrice = basePrice * iDays;
                    oPayload.packagequantity = iquantity * iDays


                } else if (selectionmode === "PERSON_QTY") {
                    // if (sap.ui.getCore().byId("id_Period").getSelectedIndex() === 1 && this.SelectedFacility.MinimumQty && iquantity <= this.SelectedFacility.MinimumQty
                    //     && this.SelectedFacility.SelectionMode === "PERSON_QTY") {
                    //     finalPrice = this.SelectedFacility.MinimumPrice


                    // } 
                    // else if (this.SelectedFacility.SelectionMode === "PERSON_QTY" && iquantity > this.SelectedFacility.MinimumQty) {
                    //     var Quantity = iquantity - this.SelectedFacility.MinimumQty
                    //     finalPrice = Number(this.SelectedFacility.MinimumPrice) + (basePrice * Quantity)
                    // } else {
                    //     finalPrice = basePrice * iquantity;

                    // }
                    finalPrice = this.SelectedFacility.MinimumPrice
                    oPayload.packagequantity = iquantity
                } else if (selectionmode === "QTY" && this.SelectedFacility.UnitPrice !== "0") {
                    finalPrice = basePrice * iquantity;
                } else {
                    finalPrice = basePrice * iDays * iquantity;

                }

            }
            oPayload.SelectionMode = selectionmode

            if (oPayload.SelectionMode === "PERSON_QTY") {
                oPayload.FacilityChargeType = sap.ui.getCore().byId("id_Period").getSelectedIndex() === 1 ? "Entire Booking" : "DAILY"
            }

            if (oPayload.UnitText === "Unit Price" && oPayload.SelectionMode === "PERSON_QTY") {
                oPayload.UnitText = "Package Price"
            }
            if (oPayload.UnitText === "Package Price" && oPayload.FacilityChargeType === "DAILY") {
                oPayload.packagequantity = iquantity * iDays
                oPayload.UnitText = "Package Price"
                finalPrice = basePrice * iDays;
            } else if (oPayload.UnitText === "Package Price" && oPayload.FacilityChargeType === "Entire Booking") {
                oPayload.packagequantity = iquantity
                oPayload.UnitText = "Package Price"
                finalPrice = basePrice;
            }

            if (oPayload.CouponDiscount !== "") {
                finalPrice = finalPrice - (Number(oPayload.CouponDiscount) || 0);
            }
            oPayload.TotalAmount = finalPrice;


            oPayload.TotalMonths = oPayload.TotalUnits || "1"
            oPayload.TotalYears = oPayload.TotalUnits || "1"
            // oPayload.FacilityChargeType = sap.ui.getCore().byId("id_Period") ? sap.ui.getCore().byId("id_Period").getSelectedIndex() === 1 ? "Entire Booking" : "DAILY" : ""
            var memberName = sap.ui.getCore().byId("editMembername").getValue() || "";

            var matchedMember = oCustomerData.AllMembers.find(member =>
                member.Name === memberName
            );

            oPayload.MemberName = memberName; // if you still want name

            oPayload.MemberID = matchedMember ? matchedMember.MemberID : "";


            // Remove unwanted fields

            // Ensure array exists
            if (!oCustomerData.AllSelectedFacilities) {
                oCustomerData.AllSelectedFacilities = [];
            }

            // const oDuplicate = oCustomerData.AllSelectedFacilities.find(item =>
            //     item.FacilityName === oPayload.FacilityName &&
            //     item.FacilityChargeType === "Entire Booking" && item.MemberName === oPayload.MemberName
            // );

            // if (oDuplicate) {
            //     sap.m.MessageToast.show(this.i18nModel.getText("facilityAlreadyAdded"));
            //     return;
            // }
            // EDIT
            if (oPayload.UnitText === "Package Price" && this.edit === false) {

                const newStart = this._parseDate(oPayload.StartDate);
                const newEnd = this._parseDate(oPayload.EndDate);

                const oDuplicatedates = oCustomerData.AllSelectedFacilities.find((item, index) => {

                    // Skip current edited record
                    if (index === this._editIndex) {
                        return false;
                    }

                    if (item.MemberName !== oPayload.MemberName) {
                        return false;
                    }

                    const oldStart = this._parseDate(item.StartDate);
                    const oldEnd = this._parseDate(item.EndDate);

                    return (
                        newStart < oldEnd &&
                        newEnd > oldStart &&
                        (item.FacilityChargeType === "DAILY" || item.FacilityChargeType === "Entire Booking") &&
                        item.FacilityName === oPayload.FacilityName
                    );
                });

                if (oDuplicatedates) {
                    sap.m.MessageToast.show(this.i18nModel.getText("dateOverlapExists"));
                    return;
                }
            }

            // ADD
            if (oPayload.UnitText === "Package Price" && this.edit === true) {

                const newStart = this._parseDate(oPayload.StartDate);
                const newEnd = this._parseDate(oPayload.EndDate);

                const oDuplicatedates = oCustomerData.AllSelectedFacilities.find(item => {

                    if (item.MemberName !== oPayload.MemberName) {
                        return false;
                    }

                    const oldStart = this._parseDate(item.StartDate);
                    const oldEnd = this._parseDate(item.EndDate);

                    return (
                        newStart < oldEnd &&
                        newEnd > oldStart &&
                        (item.FacilityChargeType === "DAILY" || item.FacilityChargeType === "Entire Booking") &&
                        item.FacilityName === oPayload.FacilityName
                    );
                });

                if (oDuplicatedates) {
                    sap.m.MessageToast.show(this.i18nModel.getText("dateOverlapExists"));
                    return;
                }
            }

            if (!oPayload.MemberName && this.edit === true) {
                const newStart = this._parseDate(oPayload.StartDate);
                const newEnd = this._parseDate(oPayload.EndDate);

                const oDuplicatedates = oCustomerData.AllSelectedFacilities.find(item => {



                    const oldStart = this._parseDate(item.StartDate);
                    const oldEnd = this._parseDate(item.EndDate);

                    //  Block ONLY if dates overlap
                    const isOverlap = newStart < oldEnd && newEnd > oldStart && item.FacilityName === oPayload.FacilityName;

                    return isOverlap;
                });

                if (oDuplicatedates) {
                    sap.m.MessageToast.show(this.i18nModel.getText("dateOverlapExists"));
                    return;
                }
            }

            if (!oPayload.MemberName && this.edit === false) {
                const newStart = this._parseDate(oPayload.StartDate);
                const newEnd = this._parseDate(oPayload.EndDate);

                const oDuplicatedates = oCustomerData.AllSelectedFacilities.find((item, index) => {

                    //  Skip same row while editing
                    if (this.edit === false && index === this._editIndex) {
                        return false;
                    }

                    const oldStart = this._parseDate(item.StartDate);
                    const oldEnd = this._parseDate(item.EndDate);

                    return (
                        newStart < oldEnd &&
                        newEnd > oldStart &&
                        item.FacilityName === oPayload.FacilityName
                    );
                });

                if (oDuplicatedates) {
                    sap.m.MessageToast.show(
                        this.i18nModel.getText("dateOverlapExists")
                    );
                    return;
                }
            }

            if (oPayload.MemberName && this.edit === true) {
                const newStart = this._parseDate(oPayload.StartDate);
                const newEnd = this._parseDate(oPayload.EndDate);

                const oDuplicatedates = oCustomerData.AllSelectedFacilities.find(item => {

                    //  Only check for SAME member
                    if (item.MemberName !== oPayload.MemberName) {
                        return false;
                    }

                    const oldStart = this._parseDate(item.StartDate);
                    const oldEnd = this._parseDate(item.EndDate);

                    //  Block ONLY if dates overlap
                    const isOverlap = newStart < oldEnd && newEnd > oldStart && item.FacilityName === oPayload.FacilityName;

                    return isOverlap;
                });

                if (oDuplicatedates) {
                    sap.m.MessageToast.show(this.i18nModel.getText("dateOverlapExists"));
                    return;
                }
            }
            if (oPayload.MemberName && this.edit === false) {
                const newStart = this._parseDate(oPayload.StartDate);
                const newEnd = this._parseDate(oPayload.EndDate);

                const oDuplicatedates = oCustomerData.AllSelectedFacilities.find((item, index) => {

                    if (item.MemberName !== oPayload.MemberName) {
                        return false;
                    }

                    //  Skip same row while editing
                    if (this.edit === false && index === this._editIndex) {
                        return false;
                    }

                    const oldStart = this._parseDate(item.StartDate);
                    const oldEnd = this._parseDate(item.EndDate);

                    return (
                        newStart < oldEnd &&
                        newEnd > oldStart &&
                        item.FacilityName === oPayload.FacilityName
                    );
                });

                if (oDuplicatedates) {
                    sap.m.MessageToast.show(
                        this.i18nModel.getText("dateOverlapExists")
                    );
                    return;
                }
            }
            // UPDATE existing OR ADD new
            if (this._editIndex !== undefined) {
                oCustomerData.AllSelectedFacilities[this._editIndex] =
                    JSON.parse(JSON.stringify(oPayload));
            } else {
                oCustomerData.AllSelectedFacilities.push(
                    JSON.parse(JSON.stringify(oPayload))
                );
            }

            // Recalculate totals
            var total = 0;
            oCustomerData.AllSelectedFacilities.forEach(function (fac) {
                total += Number(fac.TotalAmount) || 0;
            });

            oCustomerData.TotalFacilityPrice = total;

            oCustomerData.RentPrice = oCustomerData.RentPrice || 0;
            oCustomerData.SubTotal = (total + (oCustomerData.RentPrice || 0)) - Number(oCustomerData.Discount);

            if (oCustomerData.GSTType === "IGST") {
                oCustomerData.IGST = oCustomerData.SubTotal * oCustomerData.GSTValue / 100;
                oCustomerData.GrandTotal = oCustomerData.SubTotal + oCustomerData.IGST;

            } else {
                oCustomerData.SGST = oCustomerData.SubTotal * oCustomerData.GSTValue / 100;
                oCustomerData.CGST = oCustomerData.SubTotal * oCustomerData.GSTValue / 100;
                oCustomerData.GrandTotal = oCustomerData.SubTotal + oCustomerData.SGST + oCustomerData.CGST;

            }

            oCustomerData.DueAmount = oCustomerData.GrandTotal - oCustomerData.PaymentPaid;

            // Update model
            oCustomerModel.setData(oCustomerData);
            oCustomerModel.refresh(true);

            this.HM_Dialog.close();
            sap.m.MessageToast.show(this.i18nModel.getText("facilityUpdatedSuccessfully"));

            this._editIndex = undefined;
        },

        onEditBooking: async function () {
            // this.applyCountryStateCityFilters();
            this.sMessage=""

            const oMobile = this.byId("CD_ID_idPhone");
            const oView = this.getView();

            const oLoginModel = this.getOwnerComponent().getModel("LoginModel");
            const oUser = oLoginModel ? oLoginModel.getData() : null;

            // ❗ User NOT logged in
            if (!(oUser?.UserID || oUser?.EmployeeID)) {

                // remember action to resume after login
                this._pendingAction = "EditBooking";

                if (!this._oLoginAlertDialog) {
                    this._oLoginAlertDialog = sap.ui.xmlfragment(
                        this.createId("LoginAlertDialog"),
                        "sap.ui.com.project1.fragment.AdminDetailsSignin",
                        this
                    );
                    oView.addDependent(this._oLoginAlertDialog);
                }

                this._oLoginAlertDialog.open();
                return;
            }

            // USER IS LOGGED IN → CONTINUE
            this.getBusyDialog();

            const response = await this.ajaxReadWithJQuery("HM_Customer", "");

            const oCustomer = response?.Customers || response?.value?.[0] || [];

            this.getView().getModel("VisibleModel").setProperty("/visible", true);

            await this.AD_onSearch()

            this.closeBusyDialog();

            var data = this.getView().getModel("CustomerData").getData();
            var model = this.getView().getModel("Bookingmodel");
            var aAvailableBeds = this.getView().getModel("Availablebeds").getData();

            // if (data.STDCode === "+91") {
            //     oMobile.setMaxLength(10);
            // } else {
            //     oMobile.setMaxLength(18);
            // }

            var filteredBeds = aAvailableBeds.filter(function (bed) {

                var assignedCount = oCustomer.filter(function (cust) {
                    return cust.BranchCode === bed.BranchCode &&
                        cust.BedType === bed.BedTypeName &&
                        cust.Status === "Assigned";
                }).length;

                var customerHasThisBed = oCustomer.some(function (cust) {
                    return cust.BookingID === data.BookingID &&
                        cust.BedType === bed.BedTypeName &&
                        (cust.Status === "Assigned" || cust.Status === "New" || cust.Status === "Confirmed");
                });

                if (assignedCount >= Number(bed.NoofPerson) && !customerHasThisBed) {
                    return false;
                }

                return true;
            });

            this.getView().getModel("Availablebeds").setData(filteredBeds);

            this.Coupon();
            this.getView().byId("couponInput").setShowValueHelp(true);

            model.setProperty("/BedTypeName", data.BedType);
            model.setProperty("/CouponCode", data.CouponCode);
            model.setProperty("/OriginalCouponCode", data.OriginalCouponCode || data.CouponCode);
            model.setProperty("/OriginalCouponDiscount", data.OriginalCouponDiscount ?? data.Discount);
            model.setProperty("/UnitText", data.PaymentType);
            model.setProperty("/StartDate", data.StartDate);
            model.setProperty("/EndDate", data.EndDate);
            model.setProperty("/CustomerName", data.CustomerName);
            model.setProperty("/DateOfBirth", data.DateOfBirth);
            model.setProperty("/Gender", data.Gender);
            model.setProperty("/CustomerEmail", data.CustomerEmail);
            model.setProperty("/Country", data.Country);
            model.setProperty("/State", data.State);
            model.setProperty("/City", data.City);
            model.setProperty("/STDCode", data.STDCode);
            model.setProperty("/MobileNo", data.MobileNo);
            model.setProperty("/Salutation", data.Salutation);
            model.setProperty("/Address", data.Address);

            // if (model.getProperty("/Salutation") === "Dr.") {
            //     this.getView().byId("Ad_id_gender").setEnabled(true);
            // } else {
            //     this.getView().byId("Ad_id_gender").setEnabled(false);
            // }

            if (data.PaymentType === "Per Month") {
                model.setProperty("/UnitText", "monthly");
            } else if (data.PaymentType === "Per Day") {
                model.setProperty("/UnitText", "daily");
            } else if (data.PaymentType === "Per Year") {
                model.setProperty("/UnitText", "yearly");
            }

            if (data.PaymentType !== "daily" || data.PaymentType !== "Per Day") {
                this.byId("idMonthYearSelect").setVisible(false);
            }

            if (data.PaymentType === "monthly" || data.PaymentType === "Per Month") {
                model.setProperty("/DurationUnit", data.Duration);
                this.byId("idMonthYearSelect").setVisible(true);
            } else if (data.PaymentType === "yearly" || data.PaymentType === "Per Year") {
                model.setProperty("/DurationUnit", data.Duration);
                this.byId("idMonthYearSelect").setVisible(true);
            }
              if(data.Status==="New"){
               this.getView().getModel("VisibleModel").setProperty("/visible", false);
               this.getView().byId("idMonthYearSelect").setVisible(false);
              }
            this.getView().getModel("VisibleModel").setProperty("/IsCouponApplied", !!data.CouponCode);
        },

        onBookingEditDateChange:async function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            var oBookingModel = this.getView().getModel("Bookingmodel");
            var oCustomerModel = this.getView().getModel("CustomerData");
            var oData = oBookingModel.getData();

            var CustData = oCustomerModel.getData();


            
                const bedName = oData.BedTypeName.replace(/\s*-\s*(AC|NON-AC)$/i, "").trim();
                const acType = oData.BedTypeName.includes("NON-AC") ? "NON-AC" : "AC";
        

            var sStart = oData.StartDate;
            var sEnd = oData.EndDate;
            var sUnit = oData.UnitText; // daily / monthly / yearly

            // Get selected duration from <Select>
            var duration = oData.DurationUnit ? parseInt(oData.DurationUnit) : 1;

            // Rent handling
            let originalRent = oCustomerModel.getProperty("/OrginalRentPrice");
            if (!originalRent) {
                originalRent = oCustomerModel.getProperty("/OrginalRentPrice") || 0;
                oCustomerModel.setProperty("/OriginalRentPrice", originalRent);
            }

            if (!sStart || !sUnit) {
                return;
            }

            // Convert dates if dd/mm/yyyy
            if (sStart.includes("/")) {
                sStart = sStart.split("/").reverse().join("-");
            }
            if (sEnd && sEnd.includes("/")) {
                sEnd = sEnd.split("/").reverse().join("-");
            }

            var oStart = new Date(sStart);
            var oEnd = sEnd ? new Date(sEnd) : null;

            // Set MinDate on EndDate picker
            var oEndDatePicker = this.byId("editEndDate");
            if (oEndDatePicker) {
                var oDate = new Date(sStart);
                oDate.setDate(oDate.getDate() + 1);
                oEndDatePicker.setMinDate(oDate);
            }

            

            // DAILY CALCULATION
            if (sUnit === "daily" || sUnit === "Per Day") {

                if (!oEnd) {
                    sap.m.MessageToast.show(this.i18nModel.getText("pleaseSelectEndDateforDailyCalculation"));
                    return;
                }

                // Validate EndDate >= StartDate
                if (oEnd <= oStart) {
                    // Clear EndDate
                    oBookingModel.setProperty("/EndDate", "");
                    if (oEndDatePicker) oEndDatePicker.setValue("");

                    sap.m.MessageToast.show(this.i18nModel.getText("endDatecannotbeearlierthanStartDate"));
                    return;
                }

                // Calculate day difference
                var diffTime = oEnd - oStart;
                var diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;

                oCustomerModel.setProperty("/RentPrice", diffDays * originalRent);
                oCustomerModel.setProperty("/Duration", diffDays);

                var fFacilityPrice = oCustomerModel.getProperty("/TotalFacilityPrice") || 0

                var SubTotal = diffDays * originalRent + (oCustomerModel.getProperty("/TotalFacilityPrice"))

                var SubTotal = SubTotal - Number(CustData.Discount)
                var CGST = SubTotal * CustData.GSTValue / 100
                let TotalAmount;

                if (CustData.GSTType === "IGST") {
                    TotalAmount = SubTotal + CGST;
                } else if (CustData.GSTType === "CGST/SGST") {
                    TotalAmount = SubTotal + CGST + CGST;
                } else {
                    TotalAmount = SubTotal
                }


                if (CustData.GSTType === "IGST") {
                    oCustomerModel.setProperty("/IGST", CGST)


                } else {
                    oCustomerModel.setProperty("/SGST", CGST)
                    oCustomerModel.setProperty("/CGST", CGST)

                }

                oCustomerModel.setProperty("/GrandTotal", TotalAmount);
                oCustomerModel.setProperty("/DueAmount", TotalAmount - CustData.PaymentPaid);
                oCustomerModel.setProperty("/SubTotal", SubTotal);
                oCustomerModel.setProperty("/Discount", CustData.Discount)

                oData.EndDate = this._formatDate(oEnd);

                 if(oData.StartDate && oData.EndDate){

               var filters={
                   StartDate: oData.StartDate.split("/").reverse().join("-"),
                   EndDate:oData.EndDate.split("/").reverse().join("-"),
                   BranchCode:CustData.BranchCode,
                   Name:bedName,
                   ACType:acType,
                   PropertyType:CustData.PropertyType,
                   BookingID:CustData.BookingID
                }
                this.getBusyDialog()
               const response =await this.ajaxReadWithJQuery("HM_BookingSummary", filters);
              if (response.roomStatus === "Fully Booked") {

 

    MessageBox.error(this.i18nModel.getText("Bookingfull"));
     this.Date=false
     this.closeBusyDialog()
    return;
}
     this.closeBusyDialog()

       this.Date=true
            }

                oBookingModel.refresh();
                return;
            }

            // MONTHLY CALCULATION
            // MONTHLY CALCULATION
            if (sUnit === "monthly" || sUnit === "Per Month") {

               var startDay = oStart.getDate();

var targetMonth = oStart.getMonth() + duration;
var targetYear = oStart.getFullYear();

// Check if the start date is the last day of its month
var startMonthLastDay = new Date(oStart.getFullYear(), oStart.getMonth() + 1, 0).getDate();
var isStartLastDay = (startDay === startMonthLastDay);

// Last day of target month
var targetMonthLastDay = new Date(targetYear, targetMonth + 1, 0).getDate();

// If start date was the last day, snap to target month's last day; otherwise, cap at target month's last day
var endDay = isStartLastDay ? targetMonthLastDay : Math.min(startDay, targetMonthLastDay);

oEnd = new Date(targetYear, targetMonth, endDay);

                var diffMonths = duration;

                oCustomerModel.setProperty("/Duration", diffMonths);
                oCustomerModel.setProperty("/RentPrice", diffMonths * originalRent);

                var SubTotal = (diffMonths * originalRent +
                    (oCustomerModel.getProperty("/TotalFacilityPrice") || 0))
                    - Number(CustData.Discount);

                var CGST = SubTotal * CustData.GSTValue / 100;
                let TotalAmount;

                if (CustData.GSTType === "IGST") {
                    TotalAmount = SubTotal + CGST;
                    oCustomerModel.setProperty("/IGST", CGST);
                } else if (CustData.GSTType === "CGST/SGST") {
                    TotalAmount = SubTotal + (CGST * 2);
                    oCustomerModel.setProperty("/CGST", CGST);
                    oCustomerModel.setProperty("/SGST", CGST);
                } else {
                    TotalAmount = SubTotal;
                }

                oCustomerModel.setProperty("/GrandTotal", TotalAmount);
                oCustomerModel.setProperty("/DueAmount", TotalAmount - CustData.PaymentPaid);
                oCustomerModel.setProperty("/SubTotal", SubTotal);
                oCustomerModel.setProperty("/Discount", CustData.Discount);
            }

            // YEARLY CALCULATION
            if (sUnit === "yearly" || sUnit === "Per Year") {

                // Reset EndDate to StartDate always
                oEnd = new Date(oStart);

                // Add selected duration years
                oEnd.setFullYear(oEnd.getFullYear() + duration);
                oEnd.setDate(oEnd.getDate());
                var diffDays = oBookingModel.getProperty("/DurationUnit");
                oCustomerModel.setProperty("/RentPrice", diffDays * originalRent);

                var SubTotal = (diffDays * originalRent + (oCustomerModel.getProperty("/TotalFacilityPrice"))) - Number(CustData.Discount)

                var CGST = SubTotal * CustData.GSTValue / 100
                let TotalAmount;

                if (CustData.GSTType === "IGST") {
                    TotalAmount = SubTotal + CGST;
                } else if (CustData.GSTType === "CGST/SGST") {
                    TotalAmount = SubTotal + CGST + CGST;
                } else {
                    TotalAmount = SubTotal
                }

                if (CustData.GSTType === "IGST") {
                    oCustomerModel.setProperty("/IGST", CGST)


                } else {
                    oCustomerModel.setProperty("/SGST", CGST)
                    oCustomerModel.setProperty("/CGST", CGST)
                }

                oCustomerModel.setProperty("/GrandTotal", TotalAmount);
                oCustomerModel.setProperty("/DueAmount", TotalAmount - CustData.PaymentPaid);
                oCustomerModel.setProperty("/SubTotal", SubTotal);
                oCustomerModel.setProperty("/Discount", CustData.Discount)
            }

            // Save final EndDate in yyyy-MM-dd
            oData.EndDate = this._formatDate(oEnd);


                if(oData.StartDate && oData.EndDate){

               var filters={
                   StartDate: oData.StartDate.split("/").reverse().join("-"),
                   EndDate:oData.EndDate.split("/").reverse().join("-"),
                   BranchCode:CustData.BranchCode,
                   Name:bedName,
                   ACType:acType,
                   PropertyType:CustData.PropertyType,
                   BookingID:CustData.BookingID
                }
                this.getBusyDialog()
               const response =await this.ajaxReadWithJQuery("HM_BookingSummary", filters);
              if (response.roomStatus === "Fully Booked") {

 

    MessageBox.error(this.i18nModel.getText("Bookingfull"));
     this.Date=false
     this.closeBusyDialog()
    return;
}
     this.closeBusyDialog()

       this.Date=true
            }

            oBookingModel.refresh();
        },

        _formatDate: function (oDate) {
            var yyyy = oDate.getFullYear();
            var mm = String(oDate.getMonth() + 1).padStart(2, '0');
            var dd = String(oDate.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        },

        onBookMonthYearChange: async function (oEvent) {
            const oModel = this.getView().getModel("Bookingmodel");
            const oCustomerData = this.getView().getModel("CustomerData");
            var CustData = this.getView().getModel("CustomerData").getData()
            // Store original RentPrice once if not already stored
            let originalRent = oCustomerData.getProperty("/OriginalRentPrice");
            if (!originalRent) {
                originalRent = oCustomerData.getProperty("/OrginalRentPrice") || 0;
                oCustomerData.setProperty("/OriginalRentPrice", originalRent);
            }

            const iCount = Number(oEvent.getSource().getSelectedKey()) || 1;
            const sUnit = oModel.getProperty("/UnitText");
            let sStartDate = oModel.getProperty("/StartDate"); // e.g., "24/11/2025"

            if (!sStartDate) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseSelectStartDateFirst"));
                return;
            }

            if (sStartDate.includes("/")) {
                sStartDate = sStartDate
                    .split("/")
                    .reverse()
                    .join("-");
            }

            const oStart = new Date(sStartDate);
            const startDay = oStart.getDate();
            let oEnd;

            if (sUnit === "monthly" || sUnit === "Per Month") {

            const startDay = oStart.getDate();
const startMonth = oStart.getMonth();
const startYear = oStart.getFullYear();

const targetMonth = startMonth + iCount;
const targetYear = startYear;

// Check if start date is the last day of its month
const startMonthLastDay = new Date(startYear, startMonth + 1, 0).getDate();
const isStartLastDay = (startDay === startMonthLastDay);

// Last day of target month
const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();

// Last day if start was last day, otherwise cap at target month's last day
const endDay = isStartLastDay ? lastDay : Math.min(startDay, lastDay);

oEnd = new Date(targetYear, targetMonth, endDay);

                

                oCustomerData.setProperty("/RentPrice", iCount * originalRent);

            } else if (sUnit === "yearly" || sUnit === "Per Year") {

                const targetYear = oStart.getFullYear() + iCount;
                const targetMonth = oStart.getMonth();

                // Last day of target month (handles leap years)
                const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();

                const endDay = Math.min(startDay, lastDay);

                oEnd = new Date(targetYear, targetMonth, endDay);

                oCustomerData.setProperty("/RentPrice", iCount * originalRent);
            }

            // Format yyyy-MM-dd for DatePicker
            const sFormatted = this._formatDate(oEnd);
            oModel.setProperty("/EndDate", sFormatted);

              const bedName = CustData.BedType.replace(/\s*-\s*(AC|NON-AC)$/i, "").trim();
                const acType = CustData.BedType.includes("NON-AC") ? "NON-AC" : "AC";

               var filters={
                   StartDate: oModel.getProperty("/StartDate").split('/').reverse().join('-'),
                   EndDate:sFormatted,
                   BranchCode:CustData.BranchCode,
                   Name:bedName,
                   ACType:acType,
                   PropertyType:CustData.PropertyType,
                   BookingID:CustData.BookingID
                }

            const response =await this.ajaxReadWithJQuery("HM_BookingSummary", filters);
              if (response.roomStatus === "Fully Booked") { 
    MessageBox.error(
        this.i18nModel.getText("roomFullyBooked")
    );
     this.Date=false
    return;
}
       this.Date=true
            var fPrice = oCustomerData.getProperty("/RentPrice")

            var fFacilityPrice = parseFloat(oCustomerData.getProperty("/TotalFacilityPrice") || 0);


            var SubTotal = (fPrice + fFacilityPrice) - Number(CustData.Discount)
            var CGST = SubTotal * CustData.GSTValue / 100

            let TotalAmount;

            if (CustData.GSTType === "IGST") {
                TotalAmount = SubTotal + CGST;
            } else if (CustData.GSTType === "CGST/SGST") {
                TotalAmount = SubTotal + CGST + CGST;
            } else {
                TotalAmount = SubTotal
            }


            if (CustData.GSTType === "IGST") {
                oCustomerData.setProperty("/IGST", CGST)


            } else {
                oCustomerData.setProperty("/SGST", CGST)
                oCustomerData.setProperty("/CGST", CGST)

            }

            oCustomerData.setProperty("/GrandTotal", TotalAmount);
            oCustomerData.setProperty("/DueAmount", TotalAmount - CustData.PaymentPaid);
            oCustomerData.setProperty("/SubTotal", SubTotal);
            oCustomerData.setProperty("/Discount", CustData.Discount)
            oCustomerData.setProperty("/Duration", iCount)

        },

        onCancelBooking: function () {
            this.valuestate()
            this.getView().getModel("VisibleModel").setProperty("/visible", false)
            this.byId("idMonthYearSelect").setVisible(false)
            var oCustomerData = this.getView().getModel("CustomerData").getData()

            var originalRent = Number(oCustomerData.RentPrice || 0);
            var FacilitiPrice = Number(oCustomerData.TotalFacilityPrice || 0);
            var previousDiscount = Number(this.originalDis ?? oCustomerData.Discount);;
            // Recalculate subtotal (original subtotal before coupon)
            var subtotal = originalRent + FacilitiPrice - previousDiscount; // Assuming SubTotal originally was just RentPrice
            oCustomerData.SubTotal = subtotal;

            // Recalculate taxes
            var cgst = subtotal * 0.09;
            var sgst = subtotal * 0.09;
            var grandTotal = subtotal + cgst + sgst;

            // Update model values
            oCustomerData.Discount = previousDiscount;
            oCustomerData.CGST = cgst;
            oCustomerData.SGST = sgst;
            oCustomerData.GrandTotal = grandTotal;

            // Refresh model and reset coupon flag
            this.AD_onSearch()
            this.getView().getModel("CustomerData").refresh(true);
        },

        onEditFacilityDetails: function () {
            this.edit = false
            var data = this.getView().getModel("Bookingmodel").getData()
            var oTable = this.byId("Ad_id_idFacilityRoomTableDetails");
            var oSelectedItem = oTable.getSelectedItem();

            if (!oSelectedItem) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseSelectFacilitytoEdit"));
                return;
            }


            var oContext = oSelectedItem.getBindingContext("CustomerData");
            var oSelectedData = oContext.getObject();

            this.SelectionModeedit = oSelectedData.SelectionMode
            this.SelectionMode = oSelectedData.SelectionMode


            // if (oSelectedData.UnitText === "Package Price") {
            //     sap.m.MessageToast.show(this.i18nModel.getText("wecannoteditthePackagePricefacility"));
            //     return;
            // }
            var editCouponCode = sap.ui.getCore().byId("ID_editCouponCode");

            if (editCouponCode) {
                editCouponCode.setShowValueHelp(!!oSelectedData.CouponCode);
            }


            var sStartDate = oSelectedData.StartDate.split("/").reverse().join("-"); // e.g. "2025-01-15"
            var sEndDate = oSelectedData.EndDate.split("/").reverse().join("-"); // e.g. "2025-06-14"

            if (sStartDate && sEndDate) {
                var oStart = new Date(sStartDate);
                var oEnd = new Date(sEndDate);

                var diffTime = oEnd - oStart;
                var Duration = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

                if (oSelectedData.UnitText === "Per Month") {
                   var startDay = oStart.getDate();
var endDay = oEnd.getDate();
var endMonthLastDay = new Date(oEnd.getFullYear(), oEnd.getMonth() + 1, 0).getDate();
var isEndLastDay = (endDay === endMonthLastDay);

var iMonths =
    (oEnd.getFullYear() - oStart.getFullYear()) * 12 +
    (oEnd.getMonth() - oStart.getMonth());

// If we haven't reached the same calendar day in the target month (and it's not the last day of that month)
// then the month cycle isn't complete yet, so subtract 1.
if (endDay < startDay && !isEndLastDay) {
    iMonths -= 1;
}``

iMonths = Math.max(iMonths, 1);
                } else if (oSelectedData.UnitText === "Per Year") {
                    var iMonths =
                        (oEnd.getFullYear() - oStart.getFullYear());

                }

            }

            //  STORE INDEX for update later
            this._editIndex = Number(oContext.getPath().split("/").pop());

            // Load data into edit model
            this.getView().getModel("edit").setData(Object.assign({}, oSelectedData));
            this.getView().getModel("edit").setProperty("/TotalUnits", iMonths)
            this.getView().getModel("edit").setProperty("/TotalDays", Duration)


            this.iCount = iMonths
            // Open dialog
            if (!this.HM_Dialog) {
                var oView = this.getView();
                this.HM_Dialog = sap.ui.xmlfragment("sap.ui.com.project1.fragment.Admin_Edit", this);
                oView.addDependent(this.HM_Dialog);
            }
            this.HM_Dialog.open();

                 this.getView().getModel("edit").setProperty("/UnitText", oSelectedData.UnitText)


            this.getView().getModel("CustomerData").setProperty("/minStartDate", new Date(data.StartDate.split("/").reverse().join("-")));
            this.getView().getModel("CustomerData").setProperty("/minEndDate", new Date(data.EndDate.split("/").reverse().join("-")));


            if (oSelectedData.SelectionMode === "PERSON_QTY") {
                sap.ui.getCore().byId("idUnitType").setVisible(false)
            } else {
                sap.ui.getCore().byId("idUnitType").setVisible(true)

            }


            if (oSelectedData.FacilityChargeType === "DAILY") {
                if (oSelectedData.SelectionMode === "PERSON_QTY") {
                    sap.ui.getCore().byId("editquantity").setVisible(true).setEditable(false)
                } else {
                    sap.ui.getCore().byId("editquantity").setVisible(true).setEditable(true)
                }

                sap.ui.getCore().byId("id_Period").setSelectedIndex(0)
                sap.ui.getCore().byId("editStartDate").setEditable(true)
                sap.ui.getCore().byId("editEndDate").setEditable(true)
                sap.ui.getCore().byId("editDays").setVisible(true)
            } else if (oSelectedData.FacilityChargeType === "Entire Booking") {
                if (oSelectedData.SelectionMode === "PERSON_QTY") {
                    sap.ui.getCore().byId("editquantity").setVisible(true).setEditable(false)
                } else {
                    sap.ui.getCore().byId("editquantity").setVisible(true).setEditable(true)
                }

                sap.ui.getCore().byId("id_Period").setSelectedIndex(1)
                sap.ui.getCore().byId("editStartDate").setEditable(false)
                sap.ui.getCore().byId("editEndDate").setEditable(false)
                sap.ui.getCore().byId("editDays").setVisible(false)
            } else if (oSelectedData.SelectionMode === "QTY" || (oSelectedData.quantity !== undefined && oSelectedData.quantity !== "")) {
                sap.ui.getCore().byId("editquantity").setVisible(true).setEditable(true)
                sap.ui.getCore().byId("editStartDate").setEditable(true)
                sap.ui.getCore().byId("editEndDate").setEditable(true)
                sap.ui.getCore().byId("editDays").setVisible(true)
                sap.ui.getCore().byId("id_Period").setVisible(false)

            } else {
                sap.ui.getCore().byId("editquantity").setVisible(false)

                sap.ui.getCore().byId("editStartDate").setEditable(true)
                sap.ui.getCore().byId("editEndDate").setEditable(true)
                sap.ui.getCore().byId("editDays").setVisible(true)
            }


            if (oSelectedData.UnitText === "Per Month" || oSelectedData.UnitText === "Per Year") {
                sap.ui.getCore().byId("editEndDate").setEditable(false)

            } else if (oSelectedData.FacilityChargeType !== "Entire Booking") {
                sap.ui.getCore().byId("editEndDate").setEditable(true)
            }

            if (oSelectedData.MemberName !== "") {
                sap.ui.getCore().byId("editMembername").setVisible(true)
            } else {
                sap.ui.getCore().byId("editMembername").setVisible(false)
            }

            var sSelectedFacility = oSelectedData.FacilityName;

            // 2. Get Facilities Model
            var oFacilitiesModel = this.getView().getModel("Facilities");
            var aFacilities = oFacilitiesModel.getData();

            // 3. Get RateType Model
            // 4. Get selected facility data
            var oSelectedFacility = aFacilities.find(f => f.FacilityName === sSelectedFacility);
            this.SelectedFacility = aFacilities.find(f => f.FacilityName === sSelectedFacility);

            if (!oSelectedFacility) return;
            // 5. Get booking unitText
            var oBookingModel = this.getView().getModel("Bookingmodel");
            var sUnitText = oBookingModel.getProperty("/UnitText"); // assuming the field is unitText
            var OrginalRentPrice = this.getView().getModel("CustomerData").getProperty("/OrginalRentPrice")

            if (OrginalRentPrice === "0.00") {
                sap.m.MessageToast.show(this.i18nModel.getText("diffBooking"));
                this.HM_Dialog.close();
                return;
            }

            // 6. Define allowed rate types based on booking unitText
            var aAllowedRateTypes = [];

            if (sUnitText === "Per Month" || sUnitText === "monthly") {
                aAllowedRateTypes = ["Per Month", "Per Day", "Per Hour"];
            } else if (sUnitText === "Per Day" || sUnitText === "daily") {
                aAllowedRateTypes = ["Per Day", "Per Hour"];
            } else if (sUnitText === "Per Hour") {
                aAllowedRateTypes = ["Per Hour"];
            } else {
                aAllowedRateTypes = ["Per Day", "Per Month", "Per Year", "Per Hour"];
            }
            if (oSelectedFacility.SelectionMode === "PERSON_QTY") {
                aAllowedRateTypes = ["Unit Price"];

            } else if (oSelectedFacility.SelectionMode === "QTY" && oSelectedFacility.UnitPrice !== "0") {
                aAllowedRateTypes = ["Unit Price"];
            }

            var _aOriginalRateTypes = [{
                "RateType": "Per Day"
            },
            {
                "RateType": "Per Hour"
            },
            {
                "RateType": "Per Month"
            },
            {
                "RateType": "Per Year"
            },
            {
                "RateType": "Unit Price"
            }

            ]
            // 7. Filter RateType based on facility price AND booking unitText
            var aFilteredRateTypes = _aOriginalRateTypes.filter(rt => {
                if (!aAllowedRateTypes.includes(rt.RateType)) {
                    return false;
                }
                if (rt.RateType === "Per Day") return Number(oSelectedFacility.PerDayPrice) !== 0;
                if (rt.RateType === "Per Month") return Number(oSelectedFacility.PerMonthPrice) !== 0;
                if (rt.RateType === "Per Year") return Number(oSelectedFacility.PerYearPrice) !== 0;
                if (rt.RateType === "Per Hour") return Number(oSelectedFacility.PerHourPrice) !== 0;
                if (rt.RateType === "Unit Price") return Number(oSelectedFacility.UnitPrice) !== 0;
                return true;
            });
            var oRateTypeModel = this.getView().getModel("RateType");

            // 8. Set filtered data back to RateType model
            oRateTypeModel.setData(aFilteredRateTypes);

            sap.ui.getCore().byId("idUnitType").setValueState("None")
            sap.ui.getCore().byId("editquantity").setValueState("None")
            sap.ui.getCore().byId("editStartTime").setValueState("None")
            sap.ui.getCore().byId("editEndTime").setValueState("None")
            sap.ui.getCore().byId("editHours").setValueState("None")
            sap.ui.getCore().byId("editFacilityName").setValueState("None")
            sap.ui.getCore().byId("editStartDate").setValueState("None")
            sap.ui.getCore().byId("editEndDate").setValueState("None").setMinDate(new Date(sStartDate))


        },

     
onDeleteFacilityDetails: function () {
    var that = this;

    var oTable = this.byId("Ad_id_idFacilityRoomTableDetails");
    var oSelectedItem = oTable.getSelectedItem();

    if (!oSelectedItem) {
        sap.m.MessageToast.show(
            this.i18nModel.getText("pleaseSelectFacilitytoDelete")
        );
        return;
    }

    var oCustomerModel = this.getView().getModel("CustomerData");
    var oCustomerData = oCustomerModel.getData();

    var oContext = oSelectedItem.getBindingContext("CustomerData");
    var oSelectedData = oContext.getObject();

    var sFacilityID = oSelectedData.FacilityID;
    var aFacilities = oCustomerData.AllSelectedFacilities;

    // Determine delete index
    var deleteIndex = -1;

    if (sFacilityID) {
        deleteIndex = aFacilities.findIndex(
            f => f.FacilityID === sFacilityID
        );
    }

    // Fallback by index
    if (deleteIndex === -1) {
        deleteIndex = parseInt(oContext.getPath().split("/").pop());
    }

    // Continue deletion logic
    var fnContinueDelete = function () {

        if (sFacilityID) {

            sap.m.MessageBox.confirm(
                this.i18nModel.getText(
                    "AreyousureyouwanttoDeletethisFacility"
                ),
                {
                    title: "Confirm Delete",
                    actions: [
                        sap.m.MessageBox.Action.OK,
                        sap.m.MessageBox.Action.CANCEL
                    ],
                    styleClass: "myUnifiedBtn",

                    onClose: function (oAction) {

                        if (oAction === sap.m.MessageBox.Action.OK) {

                            that.getBusyDialog();

                            that.ajaxDeleteWithJQuery(
                                "HM_BookingFacilityItems",
                                {
                                    filters: {
                                        FacilityID: sFacilityID
                                    }
                                }
                            )
                            .then(function () {

                                if (deleteIndex > -1) {
                                    aFacilities.splice(deleteIndex, 1);
                                }

                                that._recalculateFacilityTotals(oCustomerData);

                                that.closeBusyDialog();

                                oCustomerModel.refresh(true);
                                oTable.removeSelections(true);

                                sap.m.MessageToast.show(
                                    that.i18nModel.getText(
                                        "facilityDeletedSuccessfully"
                                    )
                                );

                            })
                            .catch(function () {

                                that.closeBusyDialog();

                                sap.m.MessageToast.show(
                                    that.i18nModel.getText(
                                        "failedtoDeleteFacilityfromServer"
                                    )
                                );

                            });
                        }
                    }
                }
            );

            return;
        }

        // Delete local facility
        if (deleteIndex > -1) {
            aFacilities.splice(deleteIndex, 1);
        }

        that._recalculateFacilityTotals(oCustomerData);

        oCustomerModel.refresh(true);
        oTable.removeSelections(true);

        sap.m.MessageToast.show(
            that.i18nModel.getText("facilityRemovedSuccessfully")
        );

    }.bind(this);


    // Extra Bed validation
    if (oSelectedData.FacilityChargeType === "Extra Bed") {

        sap.m.MessageBox.warning(
            "Please check the associated member before deleting this Extra Bed facility.",
            {
                actions: [
                    sap.m.MessageBox.Action.OK,
                    sap.m.MessageBox.Action.CANCEL,

                ],
                emphasizedAction: sap.m.MessageBox.Action.OK,
                styleClass: "myUnifiedBtn",
                onClose: function (sAction) {

                    if (sAction === sap.m.MessageBox.Action.CANCEL) {
                        // Close message and stop deletion
                        return;
                    }

                    if (sAction === sap.m.MessageBox.Action.OK) {
                        // Continue with deletion confirmation
                        fnContinueDelete();
                    }
                }
            }
        );

        return;
    }

    // Normal facility deletion
    fnContinueDelete();
},


        // Helper: Total Calculation
        _recalculateFacilityTotals: function (oCustomerData) {
            var total = 0;
            (oCustomerData.AllSelectedFacilities || []).forEach(function (fac) {
                total += Number(fac.TotalAmount) || 0;
            });
            oCustomerData.TotalFacilityPrice = total;

            // if (oCustomerData.CouponCode || this.Code) {
            //     var oCouponData = this.getView().getModel("CouponModel").getData().
            //         find((item) => item.CouponCode === this.Code || oCustomerData.CouponCode)
            //         || {};

            //     if (oCouponData.DiscountType === "Percentage") {
            //            this.CouponDiscount = this.CouponDiscount || oCouponData.DiscountValue || "0"
            //         oCustomerData.Discount = (total + (oCustomerData.RentPrice || 0)) * Number(this.CouponDiscount) / 100
            //              if (oCouponData.UptoValue > 0 &&  oCustomerData.Discount > oCouponData.UptoValue) {
            //            oCustomerData.Discount = Number(oCouponData.UptoValue);
            //         }
            //     } else {
            //         oCustomerData.Discount = Number(oCouponData.DiscountValue)
            //     }
            //     if (total + (oCustomerData.RentPrice || 0) < Number(oCouponData.MinOrderValue)) {
            //         oCustomerData.Discount = "0.00";
            //         this.getView().getModel("VisibleModel").setProperty("/IsCouponApplied", false);
            //         this.getView().getModel("Bookingmodel").setProperty("/CouponCode", "");
            //         var oInput = this.getView().byId("couponInput");
            //         this.Code = ""
            //         oInput.setValue("");
            //         oInput.setShowValueHelp(false);
            //     }
            // }

            // oCustomerData.SubTotal = (total + (oCustomerData.RentPrice || 0) - Number(oCustomerData.Discount));
            // if(oCustomerData.GSTType==="IGST"){
            // oCustomerData.IGST = oCustomerData.SubTotal * oCustomerData.GSTValue/100;
            // oCustomerData.GrandTotal = oCustomerData.SubTotal + oCustomerData.IGST;
            // } else {
            // oCustomerData.SGST = oCustomerData.SubTotal * oCustomerData.GSTValue/100;
            // oCustomerData.CGST = oCustomerData.SubTotal * oCustomerData.GSTValue/100;
            // oCustomerData.GrandTotal = oCustomerData.SubTotal + oCustomerData.SGST + oCustomerData.CGST;
            // }
            // oCustomerData.DueAmount = oCustomerData.GrandTotal - oCustomerData.PaymentPaid

            oCustomerData.SubTotal = (total + (oCustomerData.RentPrice || 0)) - Number(oCustomerData.Discount);
            if (oCustomerData.GSTType === "IGST") {
                oCustomerData.IGST = oCustomerData.SubTotal * oCustomerData.GSTValue / 100;
                oCustomerData.GrandTotal = oCustomerData.SubTotal + oCustomerData.IGST;
            } else {
                oCustomerData.SGST = oCustomerData.SubTotal * oCustomerData.GSTValue / 100;
                oCustomerData.CGST = oCustomerData.SubTotal * oCustomerData.GSTValue / 100;
                oCustomerData.GrandTotal = oCustomerData.SubTotal + oCustomerData.SGST + oCustomerData.CGST;
            }
            oCustomerData.DueAmount = oCustomerData.GrandTotal - oCustomerData.PaymentPaid

            // oCustomerData.GrandTotal = total + (oCustomerData.RentPrice || 0);
        },

        onRoomDurationChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            var oSelectedItem = oEvent.getParameter("selectedItem");

            // If user cleared selection or typed manually
            if (!oSelectedItem) {
                var oCustomerModel = this.getView().getModel("CustomerData");
                var oBookingModel = this.getView().getModel("Bookingmodel");

                // Reset values
                oCustomerModel.setProperty("/PaymentType", "");
                oCustomerModel.setProperty("/RentPrice", 0);
                oCustomerModel.setProperty("/OrginalRentPrice", 0);
                oCustomerModel.setProperty("/GrandTotal", 0);

                oBookingModel.setProperty("/DurationUnit", "");
                oBookingModel.setProperty("/StartDate", "");
                oBookingModel.setProperty("/EndDate", "");

                return; // stop execution here
            }

            var sUnit = oEvent.getParameter("selectedItem").getKey(); // daily / monthly / yearly
            var oBookingModel = this.getView().getModel("Bookingmodel");
            var oCustomerModel = this.getView().getModel("CustomerData");
            var sBedType = oBookingModel.getProperty("/BedTypeName"); // currently selected bed type
            var aAvailableBeds = this.getView().getModel("Availablebeds").getData(); // all available beds
            oCustomerModel.setProperty("/PaymentType", sUnit);
            this.byId("idPaymentMethod1").setSelectedKey(sUnit);

            // Find the bed object
            var oSelectedBed = aAvailableBeds.find(bed => bed.BedTypeName === sBedType);
            if (oSelectedBed) {
                // Get the correct price based on duration
                var fPrice = 0;
                if (sUnit === "daily" || sUnit === "Per Day") {
                    fPrice = parseFloat(oSelectedBed.Price || 0)
                    oBookingModel.setProperty("/StartDate", "")
                    oBookingModel.setProperty("/EndDate", "")

                } else if (sUnit === "monthly" || sUnit === "Per Month") {
                    fPrice = parseFloat(oSelectedBed.MonthPrice || 0)
                    oBookingModel.setProperty("/StartDate", "")
                    oBookingModel.setProperty("/EndDate", "")
                    oBookingModel.setProperty("/DurationUnit", "1")
                } else if (sUnit === "yearly" || sUnit === "Per Year") {
                    fPrice = parseFloat(oSelectedBed.YearPrice || 0)
                    oBookingModel.setProperty("/StartDate", "")
                    oBookingModel.setProperty("/EndDate", "")
                    oBookingModel.setProperty("/DurationUnit", "1")
                };

                // Update RentPrice
                oCustomerModel.setProperty("/RentPrice", fPrice);
                oCustomerModel.setProperty("/OrginalRentPrice", fPrice);
                // Update GrandTotal
                var fFacilityPrice = parseFloat(oCustomerModel.getProperty("/TotalFacilityPrice") || 0);

                var CustData = this.getView().getModel("CustomerData").getData()
                // if (CustData.CouponCode || this.Code) {
                //     var oCouponData = this.getView().getModel("CouponModel").getData();
                //     var sEnteredCode = this.Code || CustData.CouponCode; // user entered code
                //     var oMatchedCoupon = oCouponData.find(coupon => coupon.CouponCode === sEnteredCode);

                //     if (oMatchedCoupon.MinOrderValue <= (fFacilityPrice + (CustData.RentPrice || 0))) {

                //         if (oMatchedCoupon.DiscountType === "Percentage" && this.CouponDiscount || oMatchedCoupon.DiscountType === "Percentage" && CustData.Discount) {
                //             this.CouponDiscount = this.CouponDiscount || oMatchedCoupon.DiscountValue || "0"
                //             CustData.Discount = (fFacilityPrice + (CustData.RentPrice || 0)) * Number(this.CouponDiscount) / 100
                //             if (oMatchedCoupon.UptoValue > 0 && CustData.Discount > oMatchedCoupon.UptoValue) {
                //                 CustData.Discount = Number(oMatchedCoupon.UptoValue);
                //             }
                //         } else {
                //             CustData.Discount = this.CouponDiscount || CustData.Discount || "0.00";
                //         }

                //     }
                // }
                // var SubTotal = fPrice + fFacilityPrice - Number(CustData.Discount)
                //   var CGST = SubTotal * CustData.GSTValue / 100
                // if(CustData.GSTType==="IGST"){
                // oCustomerModel.setProperty("/IGST", CGST)
                //     oCustomerModel.setProperty("/GrandTotal", SubTotal + CGST);
                // oCustomerModel.setProperty("/DueAmount", SubTotal + CGST - CustData.PaymentPaid);

                // }else{
                // oCustomerModel.setProperty("/SGST", CGST)
                // oCustomerModel.setProperty("/CGST", CGST)
                //     oCustomerModel.setProperty("/GrandTotal", SubTotal + CGST * 2);
                // oCustomerModel.setProperty("/DueAmount", SubTotal + CGST * 2 - CustData.PaymentPaid);
                // }

                // oCustomerModel.setProperty("/SubTotal", SubTotal)

                // oCustomerModel.setProperty("/Discount", CustData.Discount)
                var SubTotal = fPrice + fFacilityPrice - Number(CustData.Discount)
                var CGST = SubTotal * CustData.GSTValue / 100

                let TotalAmount;

                if (CustData.GSTType === "IGST") {
                    TotalAmount = SubTotal + CGST;
                } else if (CustData.GSTType === "CGST/SGST") {
                    TotalAmount = SubTotal + CGST + CGST;
                } else {
                    TotalAmount = SubTotal
                }
                // if (CustData.CouponCode || this.Code) {
                //     var oCouponData = this.getView().getModel("CouponModel").getData();
                //     var sEnteredCode = this.Code || CustData.CouponCode; // user entered code
                //     var oMatchedCoupon = oCouponData.find(coupon => coupon.CouponCode === sEnteredCode);



                //     if (oMatchedCoupon.MinOrderValue <= TotalAmount) {

                //         if (oMatchedCoupon.DiscountType === "Percentage" && this.CouponDiscount || oMatchedCoupon.DiscountType === "Percentage" && CustData.Discount) {
                //             this.CouponDiscount = this.CouponDiscount || oMatchedCoupon.DiscountValue || "0"
                //             CustData.Discount = TotalAmount * Number(this.CouponDiscount) / 100
                //             if (oMatchedCoupon.UptoValue > 0 && CustData.Discount > oMatchedCoupon.UptoValue) {
                //                 CustData.Discount = Number(oMatchedCoupon.UptoValue);
                //             }
                //         } else {
                //             CustData.Discount = this.CouponDiscount || CustData.Discount || "0.00";
                //         }

                //     }
                // }

                if (CustData.GSTType === "IGST") {
                    oCustomerModel.setProperty("/IGST", CGST)


                } else {
                    oCustomerModel.setProperty("/SGST", CGST)
                    oCustomerModel.setProperty("/CGST", CGST)

                }
                oCustomerModel.setProperty("/GrandTotal", TotalAmount);
                oCustomerModel.setProperty("/DueAmount", TotalAmount - CustData.PaymentPaid);
                oCustomerModel.setProperty("/SubTotal", SubTotal)

                oCustomerModel.setProperty("/Discount", CustData.Discount)
            }
        },

        onRoomBedChange:async function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            var oSelectedItem = oEvent.getParameter("selectedItem");

            if (!oSelectedItem) {
                // Clear operation
                var oCustomerModel = this.getView().getModel("CustomerData");
                oCustomerModel.setProperty("/RentPrice", 0);
                oCustomerModel.setProperty("/GrandTotal", 0);
                return;
            }

            var sBedType = oEvent.getParameter("selectedItem").getKey(); // Selected bed type
            var oBookingModel = this.getView().getModel("Bookingmodel");
            var oCustomerModel = this.getView().getModel("CustomerData");
            var CustData = this.getView().getModel("CustomerData").getData();
            // Update selected bed in Bookingmodel
            oBookingModel.setProperty("/BedTypeName", sBedType);

            var aAvailableBeds = this.getView().getModel("Availablebeds").getData(); // all available beds
            var sUnit = oCustomerModel.getProperty("/PaymentType"); // daily / monthly / yearly

            // Find the bed object
            var oSelectedBed = aAvailableBeds.find(bed => bed.BedTypeName === sBedType);

            if (oSelectedBed) {
                var fPrice = 0;
                var iDuration = 1; // default duration

                if (sUnit === "daily" || sUnit === "Per Day") {
                    fPrice = parseFloat(oSelectedBed.Price || 0);
                    // Calculate number of days
                    var sStartDate = oBookingModel.getProperty("/StartDate");
                    var sEndDate = oBookingModel.getProperty("/EndDate");

                    // Declare normalized variables
                    var sStart = "";
                    var sEnd = "";

                    // Normalize Start Date
                    if (sStartDate) {
                        if (sStartDate.includes("/")) {
                            // Convert dd/MM/yyyy → yyyy-MM-dd
                            sStart = sStartDate.split("/").reverse().join("-");
                        } else {
                            sStart = sStartDate;
                        }
                    }

                    // Normalize End Date
                    if (sEndDate) {
                        if (sEndDate.includes("/")) {
                            sEnd = sEndDate.split("/").reverse().join("-");
                        } else {
                            sEnd = sEndDate;
                        }
                    }
                    if (sStart && sEnd) {
                        var dStart = new Date(sStart);
                        var dEnd = new Date(sEnd);
                        // +1 to include start and end day
                        iDuration = Math.ceil((dEnd - dStart) / (1000 * 60 * 60 * 24));
                    }
                } else if (sUnit === "monthly" || sUnit === "Per Month") {
                    fPrice = parseFloat(oSelectedBed.MonthPrice || 0);
                    // Get selected months
                    iDuration = parseInt(oBookingModel.getProperty("/DurationUnit")) || 1;
                } else if (sUnit === "yearly" || sUnit === "Per Year") {
                    fPrice = parseFloat(oSelectedBed.YearPrice || 0);
                    // Get selected years
                    iDuration = parseInt(oBookingModel.getProperty("/DurationUnit")) || 1;
                }

                // Multiply by duration
                var fOriginalRentPrice = fPrice * iDuration;

                // Update model
                oCustomerModel.setProperty("/RentPrice", fOriginalRentPrice);
                oCustomerModel.setProperty("/OrginalRentPrice", fPrice);

                // Recalculate GrandTotal
                var fFacilityPrice = parseFloat(oCustomerModel.getProperty("/TotalFacilityPrice") || 0);

                var abeds = this.getView().getModel("Beddetails").getData().HM_BedType
                var Bedname = sBedType.replace(/\s*-\s*(AC|NON-AC)$/i, "").trim()
                var Acname = sBedType.includes("NON-AC") ? "NON-AC" : "AC"
                var Deposit = abeds.find((item) => {
                    if (item.Name === Bedname && item.BranchCode === CustData.BranchCode &&
                        item.ACType === Acname) {
                        return item.Deposit
                    }
                })

                var SubTotal = fOriginalRentPrice + fFacilityPrice - Number(CustData.Discount)
                var CGST = SubTotal * CustData.GSTValue / 100

                let TotalAmount;

                if (CustData.GSTType === "IGST") {
                    TotalAmount = SubTotal + CGST;
                } else if (CustData.GSTType === "CGST/SGST") {
                    TotalAmount = SubTotal + CGST + CGST;
                } else {
                    TotalAmount = SubTotal
                }
             

                if (CustData.GSTType === "IGST") {
                    oCustomerModel.setProperty("/IGST", CGST)


                } else {
                    oCustomerModel.setProperty("/SGST", CGST)
                    oCustomerModel.setProperty("/CGST", CGST)

                }
                oCustomerModel.setProperty("/GrandTotal", TotalAmount);
                oCustomerModel.setProperty("/DueAmount", TotalAmount - CustData.PaymentPaid);
                oCustomerModel.setProperty("/SubTotal", SubTotal)

                oCustomerModel.setProperty("/Discount", CustData.Discount)
                oCustomerModel.setProperty("/Deposit", Deposit.Deposit)
            }
              if(oBookingModel.getProperty("/StartDate") && oBookingModel.getProperty("/EndDate")){

               var filters={
                   StartDate: oBookingModel.getProperty("/StartDate").split("/").reverse().join("-"),
                   EndDate:oBookingModel.getProperty("/EndDate").split("/").reverse().join("-"),
                   BranchCode:CustData.BranchCode,
                   Name:Bedname,
                   ACType:Acname,
                   PropertyType:CustData.PropertyType,
                   BookingID:CustData.BookingID
                }
                this.getBusyDialog()
               const response =await this.ajaxReadWithJQuery("HM_BookingSummary", filters);
              if (response.roomStatus === "Fully Booked") {

 

    MessageBox.error( this.i18nModel.getText("Bookingfull"),);
     this.Date=false
     this.closeBusyDialog()
    return;
}
     this.closeBusyDialog()

       this.Date=true
            }
        },

        onEditTimeChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            var oModel = this.getView().getModel("edit");
            var oData = oModel.getData();
            var sStart = oData.StartTime; // Example: "9" or "09"
            var sEnd = oData.EndTime; // Example: "17" or "17"

            if (!sStart || !sEnd) {
                return;
            }

            // Convert to number
            var startHour = parseFloat(sStart);
            var endHour = parseFloat(sEnd);

            // Validate numbers
            if (isNaN(startHour) || isNaN(endHour)) {
                sap.m.MessageToast.show(this.i18nModel.getText("invalidHourFormat"));
                oModel.setProperty("/TotalHour", "");
                return;
            }

            // Validate end > start
            if (endHour < startHour) {
                sap.m.MessageToast.show(this.i18nModel.getText("endTimeShouldbeGreaterthanStartTime"));
                oModel.setProperty("/TotalHour", "");
                return;
            }

            // Difference
            var diff = endHour - startHour;

            // Format (optional)
            var formatted = diff;
            oModel.setProperty("/TotalHour", formatted);
        },

        onCountrySelectionChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            const oView = this.getView();
            const oModel = oView.getModel("Bookingmodel");
            const oPhoneInput = this.byId("CD_ID_idPhone")
            const oStateCB = oView.byId("CC_id_State");
            const oCityCB = oView.byId("CC_id_City");
            const oSTD = oView.byId("CC_id_STDCode");

            const oItem = oEvent.getSource().getSelectedItem();
            if (!oItem) return;

            // Clear state + city
            oModel.setProperty("/State", "");
            oModel.setProperty("/City", "");

            oStateCB.setSelectedKey("");
            oCityCB.setSelectedKey("");
            oCityCB.setValue("");
            oStateCB.getBinding("items")?.filter([]);
            oCityCB.getBinding("items")?.filter([]);
            oSTD.setValue("");

            const sCountryName = oItem.getText();
            const sCountryCode = oItem.getAdditionalText();
            if (sCountryName === "India") {
                oPhoneInput.setMaxLength(10);
            } else {
                oPhoneInput.setValue("");
                oPhoneInput.setMaxLength(18);
            }

            oModel.setProperty("/country", sCountryName);

            // Fetch country STD code
            const aCountryData = this.getOwnerComponent().getModel("CountryModel").getData();
            const oCountryObj = aCountryData.find(c => c.countryName === sCountryName);
            oModel.setProperty("/STDCode", oCountryObj?.stdCode || "");
            oSTD.setValue(oCountryObj?.stdCode || "");

            // Filter state list
            oStateCB.getBinding("items")?.filter([
                new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
            ]);
        },

        onSTDChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);

            const oSTD = this.byId("CC_id_STDCode");
            const oMobile = this.byId("CD_ID_idPhone");

            const std = oSTD.getValue();
            oMobile.setValue("");

            // Dynamic maxLength
            if (std === "+91") {
                oMobile.setMaxLength(10);
            } else {
                oMobile.setMaxLength(18);
            }

        },

        onAdminChangeSalutation: function (oEvent) {
            const oSalutation = oEvent.getSource();
            const sKey = oSalutation.getSelectedKey();
            const oGender = this.getView().byId("Ad_id_gender");
            //  Clear salutation error immediately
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

            //  Strict validation (CONTROL, not event)
            utils._LCstrictValidationSelect(oSalutation);
        },

        CC_onChangeState: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
            const oView = this.getView();
            const oModel = oView.getModel("Bookingmodel");
            const oItem = oEvent.getSource().getSelectedItem();
            const oCityCB = oView.byId("CC_id_City");
            const oCountryCB = oView.byId("CC_id_Country");

            // Reset
            oModel.setProperty("/City", "");
            oCityCB.setSelectedKey("");
            oCityCB.setValue("");
            oCityCB.getBinding("items")?.filter([]);

            if (!oItem) {
                oModel.setProperty("/State", "");
                return;
            }

            const sStateName = oItem.getKey();
            const sCountryCode = oCountryCB.getSelectedItem()?.getAdditionalText();
            oModel.setProperty("/State", sStateName);

            // Apply city filter
            oCityCB.getBinding("items")?.filter([
                new sap.ui.model.Filter("stateName", sap.ui.model.FilterOperator.EQ, sStateName),
                new sap.ui.model.Filter("countryCode", sap.ui.model.FilterOperator.EQ, sCountryCode)
            ]);
        },

        onChange: function (oEvent) {
            const oInput = oEvent.getSource();
            utils._LCvalidateMandatoryField(oEvent);
            if (oInput.getValue() === "") oInput.setValueState("None");
        },

        onmobileChange: function (oEvent) {
            utils.onNumber(oEvent);

            const oSTD = this.byId("CC_id_STDCode");
            const oMobile = this.byId("CD_ID_idPhone");

            const std = oSTD.getValue().trim(); // get STD code
            const mobileValue = oMobile.getValue().trim();

            // Reset value state if empty
            if (mobileValue === "") {
                oMobile.setValueState("None");
                return;
            }

            // Determine required length
            let requiredLength = 10;

            // Validate length
            if (std === "+91" && mobileValue.length === requiredLength) {
                oMobile.setValueState("None");
                oMobile.setMaxLength(10); // valid
            } else {
                oMobile.setValueState("Error"); // invalid
            }
            if (std != "+91") {
                oMobile.setValueState("None"); // valid

            }
        },

        onChangemail: function (oEvent) {
            utils._LCvalidateEmail(oEvent);
        },

        onDateChange: function (oEvent) {
            const oInput = oEvent.getSource();
            utils._LCvalidateDate(oEvent);
            if (oInput.getValue() === "") oInput.setValueState("None");
        },

        onPaymentTypeSelect: function (oEvent) {

            this.index = oEvent.getSource().getSelectedIndex();

            const isPayOnCheckIn = this.index === 0;
            const isUPI = this.index === 1;
            const isCard = this.index === 2;

            this._togglePaymentSections(isUPI, isCard, isPayOnCheckIn);

            const oPaymentModel = this.getView().getModel("PaymentModel");
            const oHostelModel = this.getView().getModel("HostelModel");
            var CustomerData = this.getView().getModel("CustomerData").getData();

            var Bookingdata = this.getView().getModel("Bookingmodel").getData();

            var unit = Bookingdata.UnitText ? Bookingdata.UnitText.trim().toLowerCase() : "";
            var paymentMap = {
                "monthly": "Per Month",
                "yearly": "Per Year",
                "daily": "Per Day"
            };

            // Normalize UnitText: trim and lowercase
            var normalizedUnit = paymentMap[unit] || unit;

            const paymentType = normalizedUnit

            let totalPersonsMonthly = 0;

            if (paymentType === "Per Day") {

                let baseAmount;


                baseAmount = CustomerData.GrandTotal || 0;

                totalPersonsMonthly = Number(CustomerData.PaymentPaid || 0) ? baseAmount - Number(CustomerData.PaymentPaid || 0) : baseAmount

            } else {
                let facilityAmount = 0;

                const facilities = CustomerData.AllSelectedFacilities || [];

                const bookingStart = this._parseDate(Bookingdata.StartDate);

                // First billing month
                const firstMonthStart = new Date(bookingStart);

                const firstMonthEnd = new Date(bookingStart);
                firstMonthEnd.setMonth(firstMonthEnd.getMonth() + 1);
                firstMonthEnd.setDate(firstMonthEnd.getDate() - 1);

                facilityAmount = facilities.reduce((sum, item) => {

                    const facilityStart = this._parseDate(item.StartDate);
                    const facilityEnd = this._parseDate(item.EndDate);

                    // overlap with first billing month
                    if (facilityStart <= firstMonthEnd && facilityEnd >= firstMonthStart) {

                        let totalAmount = Number(item.TotalAmount) || 0;

                        // calculate overlap period
                        const overlapStart = facilityStart > firstMonthStart ? facilityStart : firstMonthStart;
                        const overlapEnd = facilityEnd < firstMonthEnd ? facilityEnd : firstMonthEnd;

                        // total days in billing cycle
                        const totalCycleDays =
                            (firstMonthEnd - firstMonthStart) / (1000 * 60 * 60 * 24);

                        // overlap days
                        const overlapDays =
                            (overlapEnd - overlapStart) / (1000 * 60 * 60 * 24);

                        let firstMonthAmount = 0;

                        if (paymentType === "Per Year") {

                            let monthlyAmount = totalAmount / 12;
                            firstMonthAmount = (monthlyAmount / totalCycleDays) * overlapDays;

                        } else if (paymentType === "Per Month") {
                            if (item.UnitText === "Per Month") {
                                const totalMonths =
                                    (facilityEnd.getFullYear() - facilityStart.getFullYear()) * 12 +
                                    (facilityEnd.getMonth() - facilityStart.getMonth());

                                let monthlyAmount = totalAmount / totalMonths;

                                firstMonthAmount = (monthlyAmount / totalCycleDays) * overlapDays;
                            } else if (item.UnitText === "Per Day") {
                                firstMonthAmount = Number(item.Price) * overlapDays;
                            } else if (item.UnitText === "Unit Price") {

                                if (item.FacilityChargeType === "Entire Booking") {
                                    firstMonthAmount = Number(item.TotalAmount);

                                } else {
                                    firstMonthAmount = Number(item.Price) * Number(item.quantity) * overlapDays;
                                }
                            } else {
                                firstMonthAmount = Number(item.Price) * overlapDays * item.TotalHour;

                            }
                        } else if (paymentType === "Per Day") {
                            firstMonthAmount = (totalAmount / totalCycleDays) * overlapDays;
                        }

                        return sum + firstMonthAmount;
                    }

                    return sum;

                }, 0);
                let baseAmount;
                // if(CustomerData.PaymentPaid ==="0.00"){
                baseAmount = Number(CustomerData.PaymentPaid || 0) === "0.00" ?
                    (facilityAmount + (CustomerData.RentPrice / CustomerData.Duration)) - Number(CustomerData.PaymentPaid || 0) - Number(CustomerData.Discount) :
                    (facilityAmount + (CustomerData.RentPrice / CustomerData.Duration))
                // }else{
                //   baseAmount = facilityAmount;
                // }

                let CGST = 0;
                let SGST = 0;
                let IGST = 0;

                if (CustomerData.GSTType === "CGST/SGST") {

                    CGST = baseAmount * Number(CustomerData.GSTValue) / 100;
                    SGST = baseAmount * Number(CustomerData.GSTValue) / 100;

                } else if (CustomerData.GSTType === "IGST") {

                    IGST = baseAmount * Number(CustomerData.GSTValue) / 100;

                }

                let Gst = CGST + SGST + IGST;
                totalPersonsMonthly = Number(CustomerData.PaymentPaid || 0) ?
                    Number(CustomerData.PaymentPaid || 0) > Gst + baseAmount - Number(CustomerData.Discount) ?

                        Number(CustomerData.PaymentPaid || 0) - Gst + baseAmount - Number(CustomerData.Discount) :
                        Gst + baseAmount - Number(CustomerData.PaymentPaid || 0) - Number(CustomerData.Discount)

                    :
                    Gst + baseAmount - Number(CustomerData.Discount) || 0

            }

            oHostelModel.setProperty(
                "/PerMonthNoPerson",
                Number(totalPersonsMonthly.toFixed(2))
            );

            // PAY ON CHECKIN
            if (isPayOnCheckIn) {

                oPaymentModel.setProperty("/PaymentType", "PayOnCheckIn");
                oPaymentModel.setProperty("/Amount", "0");
                oPaymentModel.setProperty("/PaymentDate", "");


                oHostelModel.setProperty(
                    "/PayableAmountPerMonth",
                    totalPersonsMonthly
                );

                return;
            }

            // UPI OR CARD
            oPaymentModel.setProperty(
                "/PaymentType",
                isUPI ? "UPI" : "CARD"
            );
            oHostelModel.setProperty(
                "/PaymentType",
                isUPI ? "UPI" : "CARD"
            );

            oPaymentModel.setProperty(
                "/PaymentDate",
                this.Formatter.formatDate(new Date())
            );

            oPaymentModel.setProperty(
                "/Amount",
                totalPersonsMonthly
            );

            oHostelModel.setProperty(
                "/PayableAmountPerMonth",
                totalPersonsMonthly
            );
        },
        _togglePaymentSections: function (isUPI, isCard, isPayOnCheckIn) {

            const oUPI = sap.ui.getCore().byId("idUPISection1");
            const oCard = sap.ui.getCore().byId("idCardSection1");
            const oRightPanel = sap.ui.getCore().byId("idRightPanel1");

            if (isPayOnCheckIn) {

                if (oUPI) oUPI.setVisible(false);
                if (oCard) oCard.setVisible(false);
                if (oRightPanel) oRightPanel.setVisible(false);

            } else {

                if (oUPI) oUPI.setVisible(isUPI);
                if (oCard) oCard.setVisible(isCard);
                if (oRightPanel) oRightPanel.setVisible(true);
            }

            // clear all fields
            const aFields = [
                "idAmount1",
                "idPaymentTypeField1",
                "idTransactionID1",
                "idPaymentDate1",
                "idCardNumber1",
                "idCardExpiry1",
                "idCardCVV1"
            ];

            aFields.forEach(function (sId) {

                const oControl = sap.ui.getCore().byId(sId);

                if (oControl) {

                    oControl.setValue("");
                    oControl.setValueState("None");
                    oControl.setValueStateText("");
                }

            });
        },

        onMemberSearch: function (oEvent) {
            var sQuery = oEvent.getParameter("newValue") ||
                oEvent.getParameter("query") || "";

            var oTable = this.byId("abmemberSelectTable");
            var oBinding = oTable.getBinding("items");

            if (!oBinding) {
                return;
            }

            var aFilters = [];

            if (sQuery && sQuery.trim() !== "") {
                aFilters.push(
                    new sap.ui.model.Filter({
                        filters: [
                            new sap.ui.model.Filter("Name", sap.ui.model.FilterOperator.Contains, sQuery),
                            new sap.ui.model.Filter("Relation", sap.ui.model.FilterOperator.Contains, sQuery),
                            new sap.ui.model.Filter("Gender", sap.ui.model.FilterOperator.Contains, sQuery),
                            new sap.ui.model.Filter("Documents/0/FileName", sap.ui.model.FilterOperator.Contains, sQuery),
                            new sap.ui.model.Filter("Documents/0/DocumentType", sap.ui.model.FilterOperator.Contains, sQuery)
                        ],
                        and: false
                    })
                );
            }

            oBinding.filter(aFilters);
        },



         
HM_ConfirmRoom: async function (oEvent) {
    this.getBusyDialog();

    try {
        await this.AD_onSearch();

        var ID = this.getView().getModel("CustomerData").getData();

        var sBookingStatus = String(ID.Status || "").trim().toLowerCase();
        var sCouponCode = String(ID.CouponCode || "").trim();

        var bRequiresCouponCheck = sCouponCode &&
            (
                sBookingStatus === "rejected" ||
                sBookingStatus === "cancel" ||
                sBookingStatus === "cancelled"
            );

        if (bRequiresCouponCheck) {

            var oCoupon;

            try {
                this.getBusyDialog()
                var oCouponResponse = await this.ajaxReadWithJQuery(
                    "HM_CouponBookingCount",
                    {
                        CouponCode: sCouponCode,
                        Status: "Active"
                    }
                );
                this.closeBusyDialog()

                var vCouponData = oCouponResponse && oCouponResponse.data;

                var aCoupons = Array.isArray(vCouponData)
                    ? vCouponData
                    : (vCouponData ? [vCouponData] : []);

                var sBranchCode = String(ID.BranchCode || "").trim();

                oCoupon = aCoupons.find(function (oCouponData) {
                    return oCouponData &&
                        String(oCouponData.CouponCode || "").trim().toUpperCase() ===
                        sCouponCode.toUpperCase() &&
                        String(oCouponData.BranchCode || "").trim() === sBranchCode;
                });

            } catch (oError) {

                MessageBox.error(
                    this.i18nModel.getText("unableVerifyCoupon"),
                    {
                        styleClass: "myUnifiedBtn"
                    }
                );

                return;
            }

            var bCouponExpired = !!oCoupon &&
                (
                    String(oCoupon.Status || "").trim().toLowerCase() === "expired" ||
                    this._isCouponExpired(oCoupon.EndDate)
                );

            var bCouponInvalid = !oCoupon ||
                String(oCoupon.Status || "").trim().toLowerCase() !== "active" ||
                this._isCouponNotStarted(oCoupon.StartDate) ||
                Number(oCoupon.couponUsedCount || 0) >= Number(oCoupon.MaxUses || 0);

            if (bCouponExpired || bCouponInvalid) {

                // Remove applied coupon
                this.oncancelCoupon();

                this.getView().getModel("CustomerData")
                    .setProperty("/OriginalCouponCode", "");

                this.getView().getModel("CustomerData")
                    .setProperty("/OriginalCouponDiscount", 0);

                this.getView().getModel("Bookingmodel")
                    .setProperty("/OriginalCouponCode", "");

                this.getView().getModel("Bookingmodel")
                    .setProperty("/OriginalCouponDiscount", 0);

                var sCouponErrorMessage = this.i18nModel.getText(
                    bCouponExpired ? "Couponisexpired" : "ExpireCouponCode"
                );



                    ID.CouponCode = "";
                    ID.CouponCount = "";
                    ID.Discount = "0.00";


              
                // Show message and wait until user clicks OK
                await new Promise((resolve) => {

                    MessageBox.information(sCouponErrorMessage, {
                        actions: [MessageBox.Action.OK],
                        styleClass: "myUnifiedBtn",

                        onClose: function () {
                            resolve();
                        }
                    });

                });

                // After clicking OK, execution continues below
            }
        }

        // Room details
        // var RoomData = this.getOwnerComponent()
        //     .getModel("RoomDetailsModel").getData();

        // var HostelData = this.getOwnerComponent()
        //     .getModel("HostelModelcheckrooms").getData().filter((item) => {

        //         return (
        //             (item.Status === "Assigned" || item.Status === "Confirmed") &&
        //             item.BedType === ID.BedType &&
        //             item.BranchCode === ID.BranchCode
        //         );

        //     });

        // var SelectedRoom = RoomData.filter((item) => {

        //     return item.BedTypeName === ID.BedType &&
        //         item.BranchCode === ID.BranchCode;

        // });

        // Generate confirmation PDF
        const pdfBase64 = await this.onGeneratePDF("Confirmed");

        var Payload = {
            Status: "Confirmed",
            CustomerName: ID.CustomerName,
            Salutation: ID.Salutation,
            BookingID: ID.BookingID,
            CustomerEmail: ID.CustomerEmail || "",
            BedType: ID.BedType || "",
            BookingDate: new Date(ID.BookingDate).toISOString().split("T")[0],
            StartDate: ID.StartDate.split("/").reverse().join("-"),
            EndDate: ID.EndDate.split("/").reverse().join("-"),
            MemberID: ID.MemberID || "",
            Discount:ID.Discount || "0.00",
            Guests: ID.MemberID ? ID.MemberID.split(",").length : 1,
            RentPrice: ID.GrandTotal || 0,
            PropertyName: ID.BranchName || "",
            PropertySTD: ID.PropertySTD || "",
            PropertyMobileNo: ID.PropertyMobileNo || "",
            PropertyEmail: ID.PropertyEmail || "",
            PropertyType: ID.PropertyType,
            Currency: ID.Currency || "",
            CouponCount:ID.CouponCount || "",
            CouponCode:ID.CouponCode,
            LoginName: this.getOwnerComponent()
                .getModel("LoginModel").getData().UserName || "",

            pdfAttachment: {
                fileName: "BookingVoucher.pdf",
                mimeType: "application/pdf",
                content: pdfBase64
            }
        };

        var oBody = {
            data: Payload,
            filters: {
                BookingID: ID.BookingID
            }
        };

        var that = this;

        // Final room confirmation message
        sap.m.MessageBox.confirm(
            this.i18nModel.getText("Areyousureyouwanttoconfirmthisroombooking"),
            {
                actions: [
                    that.i18nModel.getText("YesButton"),
                    that.i18nModel.getText("NoButton")
                ],

                styleClass: "myUnifiedBtn",

                onClose: async function (oAction) {

                    if (oAction === that.i18nModel.getText("YesButton")) {

                        that.getBusyDialog();

                        try {

                            await that.ajaxUpdateWithJQuery("HM_Booking", oBody);

                            that.getView().getModel("CustomerData")
                                .setProperty("/Status", "Confirmed");
                                MessageToast.show("Booking Confirmed Successfully")

                        } catch (oError) {

                            MessageBox.error(
                                "Unable to confirm booking.",
                                {
                                    styleClass: "myUnifiedBtn"
                                }
                            );

                        } finally {
                            that.closeBusyDialog();
                        }
                    }
                }
            }
        );

    } catch (oError) {

        MessageBox.error(
            oError.message || "Something went wrong while confirming the booking.",
            {
                styleClass: "myUnifiedBtn"
            }
        );

    } finally {

        this.closeBusyDialog();
    }
},


        HM_RejectRoom:async function (oEvent) {
            this.getBusyDialog()
            await this.AD_onSearch()
            this.closeBusyDialog()

            this.ID = this.getView().getModel("CustomerData").getData()

            if (!this.RB_Dialog) {
                this.RB_Dialog = sap.ui.xmlfragment(
                    "sap.ui.com.project1.fragment.RejectDesc",
                    this
                );
                this.getView().addDependent(this.RB_Dialog);
            }
            sap.ui.getCore().byId("idRejectReason").setValue("").setValueState("None");
            this.RB_Dialog.open();

        },

        onRejectSave: async function () {

            var rejectReason = sap.ui.getCore().byId("idRejectReason").getValue();

            if (
                !utils._LCvalidateMandatoryField(
                    sap.ui.getCore().byId("idRejectReason"),
                    "ID"
                )
            ) {
                sap.m.MessageToast.show(
                    this.i18nModel.getText(
                        "pleaseFillallRequiredFieldsCorrectlybeforeSaving"
                    )
                );
                return;
            }

            var ID = this.ID;

            this.getBusyDialog();

            const pdfBase64 = await this.onGeneratePDF("Rejected");

            var Payload = {
                Status: "Rejected",
                RejectDesc: rejectReason,
                // Email Required Data
                CustomerName: ID.CustomerName,
                Salutation: ID.Salutation,
                BookingID: ID.BookingID,
                CustomerEmail: ID.CustomerEmail || "",
                BedType: ID.BedType || "",
                BookingDate: ID.BookingDate,
                StartDate: ID.StartDate ? ID.StartDate.split('/').reverse().join('-') : "",
                EndDate: ID.EndDate ? ID.EndDate.split('/').reverse().join('-') : "",
                MemberID: ID.MemberID || "",
                Guests: ID.MemberID ? ID.MemberID.split(",").length : 1,
                RentPrice: ID.GrandTotal || 0,
                PropertyName: ID.BranchName,
                PropertySTD: ID.PropertySTD || "",
                PropertyMobileNo: ID.PropertyMobileNo || "",
                PropertyEmail: ID.PropertyEmail || "",
                PropertyType: ID.PropertyType,
                Currency: ID.Currency || "",
                LoginName: this.getOwnerComponent().getModel("LoginModel").getData().UserName || "",
                "pdfAttachment": {
                    "fileName": "BookingVoucher.pdf",
                    "mimeType": "application/pdf",
                    "content": pdfBase64
                },
            };

            var oBody = {
                data: Payload,
                filters: {
                    BookingID: this.ID.BookingID
                }
            };


            await this.ajaxUpdateWithJQuery("HM_Booking", oBody);

            // this.AD_onSearch();
            this.getView().getModel("CustomerData").setProperty("/Status", "Rejected")

            MessageToast.show("Booking Rejected Successfully")

            this.closeBusyDialog();


            this.RB_Dialog.close();

        },

        onRejectCancel: function () {
            this.RB_Dialog.close();
        },

        onRejectReasonChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);

        },
        onPrimaryOccupantRadioSelect: function (oEvent) {
            const oContext = oEvent.getSource().getBindingContext("CustomerData");
            const sSelectedMemberID = oContext.getProperty("MemberID");

            const oModel = this.getView().getModel("CustomerData");
            const aDocuments = oModel.getProperty("/Documents");

            aDocuments.forEach(item => {
                item.IsPrimary = (item.MemberID === sSelectedMemberID);
            });

            oModel.setProperty("/Documents", aDocuments);
            oModel.refresh(true);
        },
       

onSaveBooking: async function () {

    if (this.Date === false) {
        sap.m.MessageBox.error(
            this.i18nModel.getText("Areyousureyouwanttoconfirmthisroombooking")
        );
        return;
    }

    this.call = false;
    this.continue = true;

    const oModel = this.getView().getModel("CustomerData");
    const CustomerData = oModel.getData();

    const facilityItems = CustomerData.AllSelectedFacilities || [];
    const documents = CustomerData.Documents || [];

    const validMemberIds = new Set(
        documents.map(d => d.MemberID).filter(Boolean)
    );

    if (validMemberIds.size === 0) {
        sap.m.MessageToast.show(
            this.i18nModel.getText("Pleaseselectatleastonemember")
        );
        return;
    }

    if (documents.length > 1) {
        const hasPrimaryMember = documents.some(
            doc => doc.IsPrimary === true
        );

        if (!hasPrimaryMember) {
            sap.m.MessageToast.show(
                this.i18nModel.getText("Pleaseselectaprimarymember")
            );
            return;
        }
    }

    const primaryMember =
        documents.find(doc => doc.IsPrimary === true) || documents[0];

    const toDelete = facilityItems.filter(f =>
        f.MemberID && !validMemberIds.has(f.MemberID)
    );

    // Common function for coupon validation and total calculation
    const continueBooking = async (updatedFacilities) => {

        // Calculate facility price
        const totalFacilityPrice = updatedFacilities.reduce(
            (total, facility) =>
                total + (Number(facility.TotalAmount) || 0),
            0
        );

        const Forcoupon =
            totalFacilityPrice + Number(CustomerData.RentPrice || 0);

        // Find coupon
        const aCoupons =
            this.getView().getModel("CouponModel")?.getData() || [];

            var CouponCode=this.getView().getModel("Bookingmodel").getProperty("/CouponCode")

        const Coupondata = aCoupons.find(item =>
            item.BranchCode === CustomerData.BranchCode &&
            item.CouponCode === CouponCode
        );

        // Validate minimum order value
        if (
            Coupondata &&
            CustomerData.CouponCode &&
            Number(Coupondata.MinOrderValue) > Forcoupon
        ) {

            await new Promise(resolve => {

                sap.m.MessageBox.warning(
                    `This coupon requires a minimum Price ${Coupondata.MinOrderValue}. Your current booking price is ${Forcoupon}. The coupon will be removed.`,
                    {
                        title: "Minimum Order Value Not Met",
                        actions: [sap.m.MessageBox.Action.OK],
                        styleClass: "myUnifiedBtn",
                        onClose: resolve
                    }
                );

            });

            CustomerData.Discount = "0.00";
            CustomerData.CouponCode = "";

            oModel.setProperty("/Discount", "0.00");
            oModel.setProperty("/CouponCode", "");

            this.oncancelCoupon();
        }

        // Calculate totals
        const SubTotal =
            Forcoupon - Number(CustomerData.Discount || 0);

        const GSTPercentage =
            Number(CustomerData.GSTValue) || 0;

        const GSTAmount =
            SubTotal * (GSTPercentage / 100);

        const GrandTotal = SubTotal + GSTAmount;

        const DueAmount =
            GrandTotal - Number(CustomerData.PaymentPaid || 0);

        // Update model
        oModel.setProperty("/TotalFacilityPrice", totalFacilityPrice);
        oModel.setProperty("/SubTotal", SubTotal);
        oModel.setProperty("/GrandTotal", GrandTotal);
        oModel.setProperty("/DueAmount", DueAmount);

        // GST calculation
        if (CustomerData.GSTType === "IGST") {

            oModel.setProperty("/IGST", GSTAmount);
            oModel.setProperty("/CGST", 0);
            oModel.setProperty("/SGST", 0);

        } else {

            const CGST = GSTAmount / 2;

            oModel.setProperty("/IGST", 0);
            oModel.setProperty("/CGST", CGST);
            oModel.setProperty("/SGST", CGST);
        }

        oModel.refresh(true);

        // Continue booking
        this.onSaveBooking1();
    };

    // If no facilities need deletion
    if (toDelete.length === 0) {
        await continueBooking(facilityItems);
        return;
    }

    // Confirm facility deletion
    sap.m.MessageBox.confirm(
        this.i18nModel.getText(
            "SomefacilitiesareassignedtodifferentmembersDoyouwanttodeletethosefacilities"
        ),
        {
            actions: [
                sap.m.MessageBox.Action.YES,
                sap.m.MessageBox.Action.NO
            ],
            emphasizedAction: sap.m.MessageBox.Action.YES,
            styleClass: "myUnifiedBtn",

            onClose: async (oAction) => {

                if (oAction !== sap.m.MessageBox.Action.YES) {
                    return;
                }

                try {

                    const aFacilityIDs = toDelete.map(
                        f => f.FacilityID
                    );

                    // Delete facilities
                    await this.ajaxDeleteWithJQuery(
                        "HM_BookingFacilityItems",
                        {
                            filters: {
                                FacilityID: aFacilityIDs
                            }
                        }
                    );

                    // Update facilities
                    const updatedFacilities = facilityItems.filter(f =>
                        !(
                            f.MemberID &&
                            !validMemberIds.has(f.MemberID)
                        )
                    );

                    oModel.setProperty(
                        "/AllSelectedFacilities",
                        updatedFacilities
                    );

                    // Validate coupon, calculate totals and continue
                    await continueBooking(updatedFacilities);

                } catch (error) {

                    console.error("Error deleting facilities:", error);

                    sap.m.MessageBox.error(
                        "Failed to delete facility items."
                    );
                }
            }
        }
    );
},


        onSaveBooking1: async function () {
            var Bookingdata = this.getView().getModel("Bookingmodel").getData();
            var CustomerData = this.getView().getModel("CustomerData").getData();
            var LoginModel = this.getView().getModel("LoginModel").getData();
            var oFacilitiesModel = this.getView().getModel("Facilities");
            var aFacilities = oFacilitiesModel.getData();
            let editedSections = [];
            if (
                JSON.stringify(this._originalDocuments || []) !==
                JSON.stringify(CustomerData.Documents || [])
            ) {
                editedSections.push("Customer Documents");
            }

            const oHostelModel = this.getView().getModel("HostelModel");

            const oInput = this.byId("CD_ID_idPhone")

            // Mandatory validation
            const isMandatoryValid = (
                utils._LCstrictValidationComboBox(this.byId("Ad_id_RoomType"), "ID") &&
                utils._LCstrictValidationComboBox(this.byId("idPaymentMethod1"), "ID") &&
                utils._LCvalidateMandatoryField(this.byId("Ad_id_editStartDate"), "ID")

            );

            if (!isMandatoryValid) {

                sap.m.MessageToast.show(this.i18nModel.getText("fillMandatoryFields"));
                return;
            }
            Bookingdata.EndDate = (Bookingdata.EndDate).includes("/") ? Bookingdata.EndDate : Bookingdata.EndDate.split('-').reverse().join('/')
            var BookingdataEndDate = (Bookingdata.EndDate).includes("/") ? this._parseDate(Bookingdata.EndDate) : Bookingdata.EndDate
const facilityItems = CustomerData.AllSelectedFacilities || [];

const duplicateFacilityIDs = [];
const duplicateItems = [];
const keptItems = [];


function getDateValue(value) {

    if (!value) {
        return null;
    }

    if (value instanceof Date) {
        return new Date(
            value.getFullYear(),
            value.getMonth(),
            value.getDate()
        );
    }

    const valueString = String(value).trim();

    // DD/MM/YYYY
    if (valueString.includes("/")) {

        const parts = valueString.split("/");

        if (parts.length === 3) {

            const day = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const year = parseInt(parts[2], 10);

            return new Date(year, month, day);
        }
    }

    // YYYY-MM-DD
    if (valueString.includes("-")) {

        const parts = valueString.split("-");

        if (parts.length >= 3) {

            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10) - 1;
            const day = parseInt(parts[2], 10);

            return new Date(year, month, day);
        }
    }

    const date = new Date(valueString);

    if (isNaN(date.getTime())) {
        return null;
    }

    return new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
    );
}


function isDateOverlap(start1, end1, start2, end2) {

    return (
        start1 < end2 &&
        start2 < end1
    );
}


facilityItems.forEach(item => {

    const facilityName = (item.FacilityName || "")
        .trim()
        .toLowerCase();

    const memberName = (item.MemberName || "")
        .trim()
        .toLowerCase();

    const startDate = getDateValue(item.StartDate);
    const endDate = getDateValue(item.EndDate);


    // If required information is missing,
    // don't treat it as duplicate
    if (
        !facilityName ||
        !startDate ||
        !endDate
    ) {

        keptItems.push(item);
        return;
    }


    let isDuplicate = false;


    // --------------------------------------------------
    // Compare with already kept records
    // --------------------------------------------------

    for (let i = 0; i < keptItems.length; i++) {

        const existingItem = keptItems[i];

        const existingFacilityName =
            (existingItem.FacilityName || "")
                .trim()
                .toLowerCase();

        const existingMemberName =
            (existingItem.MemberName || "")
                .trim()
                .toLowerCase();

        const existingStartDate =
            getDateValue(existingItem.StartDate);

        const existingEndDate =
            getDateValue(existingItem.EndDate);


        // Same facility + same member
        if (
            facilityName === existingFacilityName &&
            memberName === existingMemberName &&
            existingStartDate &&
            existingEndDate
        ) {

            // Check date overlap
            if (
                isDateOverlap(
                    startDate,
                    endDate,
                    existingStartDate,
                    existingEndDate
                )
            ) {

                isDuplicate = true;

                break;
            }
        }
    }


    // --------------------------------------------------
    // Duplicate
    // --------------------------------------------------

    if (isDuplicate) {

        duplicateItems.push(item);

        if (item.FacilityID) {
            duplicateFacilityIDs.push(item.FacilityID);
        }

    } else {

        // Keep first non-overlapping record
        keptItems.push(item);
    }

});


// --------------------------------------------------
// Delete duplicate records from backend
// HM_BookingFacilityItems
// --------------------------------------------------

if (duplicateFacilityIDs.length > 0) {

    try {

        await this.ajaxDeleteWithJQuery(
            "HM_BookingFacilityItems",
            {
                filters: {
                    FacilityID: duplicateFacilityIDs
                }
            }
        );

        console.log(
            "Deleted duplicate FacilityIDs:",
            duplicateFacilityIDs
        );

    } catch (error) {

        console.error(
            "Error deleting duplicate facility items:",
            error
        );

        sap.m.MessageBox.error(
            "Error while deleting duplicate facility records."
        );

        return;
    }
}


// --------------------------------------------------
// Update CustomerData.AllSelectedFacilities
// --------------------------------------------------

CustomerData.AllSelectedFacilities = keptItems;


// --------------------------------------------------
// Debug
// --------------------------------------------------

console.log(
    "Duplicate Items:",
    duplicateItems
);

console.log(
    "Remaining Facilities:",
    CustomerData.AllSelectedFacilities
);


            

            const documents = CustomerData.Documents || [];

            var paymentMap = {
                "monthly": "Per Month",
                "yearly": "Per Year",
                "daily": "Per Day"
            };
            if (paymentMap[Bookingdata.UnitText] === "Per Day") {

                var bValid = utils._LCvalidateMandatoryField(this.byId("editEndDate"), "ID");

                if (!bValid) {
                    sap.m.MessageToast.show(this.i18nModel.getText("fillMandatoryFields"));

                    return;
                }
            }

            var unit = Bookingdata.UnitText ? Bookingdata.UnitText.trim().toLowerCase() : "";

            if (paymentMap[unit] === "Per Day") {
                if (facilityItems.some(item => item.UnitText === "Per Month" || item.UnitText === "Per Year")) {
                    sap.m.MessageBox.error(this.i18nModel.getText("Perdayplan"), {
                        styleClass: "myUnifiedBtn"
                    });
                    return; //  stop save
                }
            }
            if (paymentMap[unit] === "Per Month") {
                if (facilityItems.some(item => item.UnitText === "Per Year")) {
                    sap.m.MessageBox.error(this.i18nModel.getText("Permonthplan"), {
                        styleClass: "myUnifiedBtn"
                    });
                    return; //  stop save
                }
            }


            const invalidFacilities = [];
            const facilitiesNotFullBooking = [];


            const bookingStartDate = this._parseDate(
                Bookingdata.StartDate
            );

            const bookingEndDate = this._parseDate(
                Bookingdata.EndDate
            );

            for (let i = 0; i < facilityItems.length; i++) {

                const item = facilityItems[i];

            let facilityStart =
    typeof item.StartDate === "string"
        ? this._parseDate(item.StartDate)
        : item.StartDate;

        let facilityEnd =
    typeof item.EndDate === "string"
        ? this._parseDate(item.EndDate)
        : item.EndDate;


          

                     const startInvalid =
                    facilityStart.getTime() < bookingStartDate.getTime();

                const endInvalid =
                    facilityEnd.getTime() > bookingEndDate.getTime();

               const facilityDateInvalid =
             facilityStart.getTime() > facilityEnd.getTime();

   const facilityOutsideBooking =
    facilityEnd.getTime() < bookingStartDate.getTime() ||
    facilityStart.getTime() > bookingEndDate.getTime();

    


                // Store only facilities having invalid dates
                if (startInvalid || endInvalid || facilityDateInvalid  ||  facilityOutsideBooking) {

                    invalidFacilities.push({
                        item: item,
                        startInvalid: startInvalid,
                        endInvalid: endInvalid,
                        facilityDateInvalid:facilityDateInvalid,
                        facilityOutsideBooking: facilityOutsideBooking

                    });
                }
                const startNotMatching =
                    facilityStart.getTime() !== bookingStartDate.getTime();

                const endNotMatching =
                    facilityEnd.getTime() !== bookingEndDate.getTime();

                if (startNotMatching || endNotMatching) {

            if ((item.UnitText || "").toLowerCase() === "per month") {

    // Helper function to safely align day while respecting month-end bounds
    const alignDateDay = function (targetDate, referenceDate) {
        const refDay = referenceDate.getDate();
        const refLastDay = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0).getDate();
        const isRefLastDay = (refDay === refLastDay);

        const targetYear = targetDate.getFullYear();
        const targetMonth = targetDate.getMonth();
        const targetLastDay = new Date(targetYear, targetMonth + 1, 0).getDate();

        // If reference is last day of its month, snap to target's last day; otherwise cap at target's last day
        const safeDay = isRefLastDay ? targetLastDay : Math.min(refDay, targetLastDay);

        return new Date(targetYear, targetMonth, safeDay);
    };

    // Change facility start & end dates safely
    facilityStart = alignDateDay(facilityStart, bookingStartDate);
    facilityEnd = alignDateDay(facilityEnd, bookingEndDate);

    // Update the item
    item.StartDate = this.Formatter.formatDate(facilityStart);
    item.EndDate = this.Formatter.formatDate(facilityEnd);
}
 if ((item.UnitText || "").toLowerCase() === "per year") {

    // Change facility start day to booking start day
    facilityStart.setDate(bookingStartDate.getDate());

    // Change facility end day to booking end day
    facilityEnd.setDate(bookingEndDate.getDate());

    // Update the item
    item.StartDate = this.Formatter.formatDate(facilityStart);
    item.EndDate = this.Formatter.formatDate(facilityEnd);
}

                    facilitiesNotFullBooking.push(item);
                }
            }



            if (invalidFacilities.length > 0) {

                let that = this;

             const sFacilities = invalidFacilities
    .map(x => {

        let message = `• ${x.item.FacilityName}`;

        const unit = (x.item.UnitText || "").toLowerCase();

        if (
            unit === "per month" ||
            unit === "per year" ||
            x.item.FacilityChargeType === "Entire Booking"
        ) {
            message += this.i18nModel.getText(
                "facilityCoversBookingPeriod"
            );
        } else {
            message += this.i18nModel.getText(
                "facilityDoesNotCoverBookingPeriod"
            );
        }

        return message;
    })
    .join("\n");
    sap.m.MessageBox.show(
    this.i18nModel.getText(
        "facilitiesOutsideBookingPeriod",
        [sFacilities]
    ),

                    {
                        icon: sap.m.MessageBox.Icon.WARNING,
                        title:this.i18nModel.getText("Date Mismatch") ,
                        actions: [this.i18nModel.getText("actionChange"),this.i18nModel.getText("actionCancel")],
                        emphasizedAction: "Change",
                        styleClass: "myUnifiedBtn",

                        onClose: function (oAction) {

                            if (oAction !== "Change") {
                                return;
                            }

                            let bookingStart = that._parseDate(Bookingdata.StartDate);

                            let bookingEnd = that._parseDate(Bookingdata.EndDate);

                            // Safety check
                            if (bookingEnd < bookingStart) {

                                sap.m.MessageToast.show(this.i18nModel.getText("endDateCannotbeforeStartDate"));

                                return;
                            }

                            let facilityItems =
                                CustomerData.AllSelectedFacilities || [];

                            /*
                             * Remove duplicate Package Price items
                             */
                            facilityItems =
                                facilityItems.filter(
                                    (item, index, self) => {

                                        if (item.UnitText?.toLowerCase() !== "package price") {
                                            return true;
                                        }

                                        const firstIndex =
                                            self.findIndex(x =>
                                                x.FacilityName ===
                                                item.FacilityName &&
                                                x.MemberName ===
                                                item.MemberName &&
                                                x.UnitText?.toLowerCase() ===
                                                "package price"
                                            );

                                        return index === firstIndex;
                                    }
                                );

                            /*
                             * Correct ONLY the invalid date
                             */
                            invalidFacilities.forEach(
                                invalid => {

                                    const item = invalid.item;


                                      if (invalid.facilityOutsideBooking) {

        item.StartDate = Bookingdata.StartDate;
        item.EndDate = Bookingdata.EndDate;

    } else {

        // Only start date is before booking start
        if (invalid.startInvalid) {
            item.StartDate = Bookingdata.StartDate;
        }

        // Only end date is after booking end
        if (invalid.endInvalid) {
            item.EndDate = Bookingdata.EndDate;
        }

        // Facility dates became invalid
        if (invalid.facilityDateInvalid) {
            item.StartDate = Bookingdata.StartDate;
            item.EndDate = Bookingdata.EndDate;
        }
    }

    // These facilities always follow the complete booking period
    if (
        item.UnitText === "Per Month" ||
        item.UnitText === "Per Year" ||
        item.FacilityChargeType === "Entire Booking"
    ) {
        item.StartDate = Bookingdata.StartDate;
        item.EndDate = Bookingdata.EndDate;
    }
               
                                }
                            );


                            const invalidItems = new Set(invalidFacilities.map(x => x.item));

                            facilityItems.forEach(item => {

                                // Valid facility → don't touch amount
                                if (!invalidItems.has(item)) {
                                    return;
                                }

                                const facilityStart = that._parseDate(item.StartDate);

                                const facilityEnd = that._parseDate(item.EndDate);

                                /*
                                 * Calculate duration based on
                                 * THIS facility's corrected dates.
                                 */
                                const diffTime = facilityEnd - facilityStart;

                                const diffDays =
                                    Math.max(
                                        1,
                                        Math.ceil(
                                            diffTime /
                                            (1000 * 60 * 60 * 24)
                                        )
                                    );

                                let oSelectedFacility =
                                    aFacilities.find(
                                        f =>
                                            f.FacilityName === item.FacilityName
                                    );

                                let unit = item.UnitText?.toLowerCase();

                                let price = Number(item.Price || 0);

                                let total = 0;

                                /*
                                 * PER DAY
                                 */
                                if (unit === "per day") {

                                    total = item.quantity
                                        ? Number(item.quantity) *
                                        diffDays *
                                        price
                                        : diffDays * price;

                                    item.TotalDays =
                                        diffDays;
                                }

                                /*
                                 * PER HOUR
                                 */
                                else if (unit === "per hour") {

                                    const totalHour =
                                        Number(
                                            item.TotalHour || 0
                                        );

                                    total = item.quantity
                                        ? Number(item.quantity) *
                                        totalHour *
                                        price *
                                        diffDays
                                        : totalHour *
                                        price *
                                        diffDays;
                                }

                                /*
                                 * PER MONTH
                                 */
                                // else if (unit === "per month") {

                                //     let months =
                                //         CustomerData.PaymentType ===
                                //             "yearly"
                                //             ? Number(
                                //                 CustomerData.Duration ||
                                //                 0
                                //             ) * 12
                                //             : Number(
                                //                 CustomerData.Duration ||
                                //                 0
                                //             );

                                //     total = item.quantity
                                //         ? Number(item.quantity) *
                                //         months *
                                //         price
                                //         : months * price;

                                //     item.TotalMonths =
                                //         months;
                                // }
                                else if (unit === "per month") {

                                    const startYear = facilityStart.getFullYear();
                                    const startMonth = facilityStart.getMonth();

                                    const endYear = facilityEnd.getFullYear();
                                    const endMonth = facilityEnd.getMonth();

                                    let months =
                                        (endYear - startYear) * 12 +
                                        (endMonth - startMonth);

                                    // If there are remaining days, count as another month
                                    if (facilityEnd.getDate() > facilityStart.getDate()) {
                                        months++;
                                    }

                                    // Minimum 1 month
                                    months = Math.max(1, months);
                                    // let  months=item.TotalMonths;

                                    total = item.quantity ? Number(item.quantity) * months * price : months * price;

                                    item.TotalMonths = months;
                                }

                                /*
                                 * PER YEAR
                                 */
                                else if (unit === "per year") {

                                    let years =
                                        Number(
                                            CustomerData.Duration || 0
                                        );

                                    total = item.quantity
                                        ? Number(item.quantity) *
                                        years *
                                        price
                                        : years * price;

                                    item.TotalYears =
                                        years;
                                }

                                /*
                                 * UNIT PRICE / PACKAGE PRICE
                                 */
                                else if (
                                    unit === "unit price" ||
                                    unit === "package price"
                                ) {

                                    /*
                                     * Entire Booking
                                     */
                                    if (
                                        item.FacilityChargeType ===
                                        "Entire Booking"
                                    ) {

                                        total = price;
                                    }

                                    /*
                                     * PERSON_QTY
                                     */
                                    else if (
                                        oSelectedFacility?.MinimumQty &&
                                        item.SelectionMode ===
                                        "PERSON_QTY"
                                    ) {

                                        total =
                                            price *
                                            diffDays;
                                    }

                                    /*
                                     * QTY
                                     */
                                    else if (
                                        oSelectedFacility?.SelectionMode ===
                                        "QTY" &&
                                        oSelectedFacility?.UnitPrice !==
                                        "0"
                                    ) {

                                        total =
                                            price *
                                            Number(
                                                item.quantity || 1
                                            );
                                    }

                                    /*
                                     * Normal calculation
                                     */
                                    else {

                                        total =
                                            price *
                                            Number(
                                                item.quantity || 1
                                            ) *
                                            diffDays;
                                    }
                                }

                                /*
                                 * Coupon Discount
                                 */
                                if (
                                    item.CouponDiscount &&
                                    item.CouponDiscount !== "0.00"
                                ) {

                                    item.TotalAmount =
                                        total -
                                        Number(
                                            item.CouponDiscount
                                        );

                                } else {

                                    item.TotalAmount =
                                        total;
                                }
                            });

                            /*
                             * Calculate total facility price.
                             *
                             * Valid facilities retain their
                             * existing TotalAmount.
                             */
                            const totalFacilityPrice =
                                facilityItems.reduce(
                                    (sum, item) =>
                                        sum +
                                        Number(
                                            item.TotalAmount || 0
                                        ),
                                    0
                                );

                            CustomerData.TotalFacilityPrice =
                                totalFacilityPrice;

                            /*
                             * Base amount
                             */
                            const rentPrice =
                                Number(
                                    CustomerData.RentPrice || 0
                                );

                            const discount =
                                Number(
                                    CustomerData.Discount || 0
                                );

                            const baseAmount =
                                rentPrice +
                                totalFacilityPrice -
                                discount;

                            /*
                             * Reset GST
                             */
                            CustomerData.CGST = 0;
                            CustomerData.SGST = 0;
                            CustomerData.IGST = 0;

                            /*
                             * CGST / SGST
                             */
                            if (
                                CustomerData.GSTType ===
                                "CGST/SGST"
                            ) {

                                const gstRate =
                                    Number(
                                        CustomerData.GSTValue || 0
                                    );

                                const totalGST =
                                    baseAmount *
                                    gstRate /
                                    100;

                                const halfGST =
                                    totalGST / 2;

                                CustomerData.CGST =
                                    halfGST;

                                CustomerData.SGST =
                                    halfGST;

                                CustomerData.GrandTotal =
                                    baseAmount +
                                    totalGST;
                            }

                            /*
                             * IGST
                             */
                            else if (
                                CustomerData.GSTType ===
                                "IGST"
                            ) {

                                const gstRate =
                                    Number(
                                        CustomerData.GSTValue || 0
                                    );

                                const igst =
                                    baseAmount *
                                    gstRate /
                                    100;

                                CustomerData.IGST =
                                    igst;

                                CustomerData.GrandTotal =
                                    baseAmount +
                                    igst;
                            }

                            /*
                             * No GST
                             */
                            else {

                                CustomerData.GrandTotal =
                                    baseAmount;
                            }

                            /*
                             * Due Amount
                             */
                            const paymentPaid =
                                Number(
                                    CustomerData.PaymentPaid || 0
                                );

                            CustomerData.DueAmount =
                                CustomerData.PaymentPaid
                                    ? CustomerData.GrandTotal -
                                    paymentPaid
                                    : CustomerData.GrandTotal;

                            /*
                             * Assign facilities back
                             */
                            CustomerData.AllSelectedFacilities =
                                facilityItems;

                            /*
                             * Refresh model
                             */
                            that
                                .getView()
                                .getModel("CustomerData")
                                .refresh(true);

                            /*
                             * Save
                             */
                            that.onSaveBooking();
                        }
                    }
                );

                return;
            }
            // Show MessageBox


            // Normalize UnitText: trim and lowercase
            var unit = Bookingdata.UnitText ? Bookingdata.UnitText.trim().toLowerCase() : "";

            if (CustomerData.OrginalRentPrice === 0 || CustomerData.OrginalRentPrice === "0.00") {
                sap.m.MessageToast.show(this.i18nModel.getText("paymentPlanNotOffered", [paymentMap[unit]]));
                return;
            }
            const customerEndDate = this._parseDate(CustomerData.EndDate);

            let facilitiesNotMatchingBookingEnd = [];

          for (let i = 0; i < facilityItems.length; i++) {
    const item = facilityItems[i];
            
    const facilityEnd = this._parseDate(item.EndDate);

    if (facilityEnd.getTime() !== bookingEndDate.getTime()) {
        facilitiesNotMatchingBookingEnd.push(item.FacilityName);
    }
}
            if (customerEndDate < bookingEndDate && facilitiesNotMatchingBookingEnd.length > 0 && this.call === false) {

                var that = this;
                  const facilityNames = [...new Set(facilitiesNotMatchingBookingEnd)];
const sFacilityNames = facilityNames
    .map(name => "• " + name)
    .join("\n");

sap.m.MessageBox.confirm(
    this.i18nModel.getText(
        "extendFacilityDuration",
        [sFacilityNames]
    ),
                  {
                    title: this.i18nModel.getText("UpgradeRequired"),
                    actions: ["Extend Now", "Maybe Later"],
                    emphasizedAction: sap.m.MessageBox.Action.OK,
                    styleClass: "myUnifiedBtn",

                    onClose: function (sAction) {

                        if (sAction === "Extend Now") {

                            let bookingEndDate = that._parseDate(Bookingdata.EndDate);


                            if (!bookingEndDate) {
                                sap.m.MessageToast.show(this.i18nModel.getText("InvalidEndDate"));
                                return;
                            }

                            //  IMPORTANT: use LET (not const)
                            let facilityItems = CustomerData.AllSelectedFacilities || [];

                            let totalFacilityPrice = 0;

                            facilityItems.forEach(item => {

                                let startDate = that._parseDate(item.StartDate);

                                if (!startDate) {
                                    return;
                                }

                                let oSelectedFacility = aFacilities.find(f =>
                                    f.FacilityName === item.FacilityName
                                );

                                //  Update End Date
                                item.EndDate = Bookingdata.EndDate;

                                let diffTime = bookingEndDate - startDate;

                                //  Prevent negative / zero
                                let diffDays = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

                                let unit = item.UnitText?.toLowerCase();
                                let price = Number(item.Price || 0);
                                let total = 0;

                                if (unit === "per day") {

                                    total = item.quantity ?
                                        item.quantity * diffDays * price :
                                        diffDays * price;

                                    item.TotalDays = diffDays;

                                } else if (unit === "per hour") {


                                    total = item.quantity ?
                                        item.quantity * Number(item.TotalHour) * price * diffDays :
                                        Number(item.TotalHour) * price * diffDays;


                                } else if (unit === "per month") {

                                    let startYear = startDate.getFullYear();
                                    let startMonth = startDate.getMonth();

                                    let endYear = bookingEndDate.getFullYear();
                                    let endMonth = bookingEndDate.getMonth();

                                    let months =
                                        (endYear - startYear) * 12 +
                                        (endMonth - startMonth);

                                    // If remaining days exist, count them as another month
                                    if (bookingEndDate.getDate() > startDate.getDate()) {
                                        months++;
                                    }

                                    // Minimum 1 month
                                    months = Math.max(1, months);

                                    total = item.quantity
                                        ? Number(item.quantity) * months * price
                                        : months * price;

                                    item.TotalMonths = months;
                                }

                                else if (unit === "per year") {

                                    let years = CustomerData.Duration;

                                    total = item.quantity ?
                                        item.quantity * years * price :
                                        years * price;

                                    item.TotalYears = years;

                                } else if (unit === "unit price" || unit === "package price") {

                                    if (item.FacilityChargeType === "Entire Booking") {

                                        total = price;

                                    } else {

                                        if (oSelectedFacility?.MinimumQty &&
                                            item.SelectionMode === "PERSON_QTY") {

                                            total = price * diffDays;

                                        } else if (oSelectedFacility.SelectionMode === "QTY" && oSelectedFacility.UnitPrice !== "0") {
                                            total = price * Number(item.quantity || 1);

                                        } else {

                                            total = price * Number(item.quantity || 1) * diffDays;
                                        }

                                    }
                                }

                                //  FIXED coupon logic (important)
                                item.TotalAmount = (item.CouponDiscount && item.CouponDiscount !== "0.00") ?
                                    total - Number(item.CouponDiscount) :
                                    total;

                                totalFacilityPrice += item.TotalAmount;
                            });

                            //  Update totals
                            CustomerData.TotalFacilityPrice = totalFacilityPrice;

                            let baseAmount = Number(CustomerData.RentPrice || 0) + totalFacilityPrice - Number(CustomerData.Discount);

                            if (CustomerData.GSTType === "CGST/SGST") {

                                const gstRate = Number(CustomerData.GSTValue) || 0;
                                const totalGST = baseAmount * gstRate / 100;
                                const halfGST = totalGST / 2;

                                CustomerData.CGST = halfGST;
                                CustomerData.SGST = halfGST;
                                CustomerData.GrandTotal = baseAmount + totalGST;

                            } else if (CustomerData.GSTType === "IGST") {

                                const gstRate = Number(CustomerData.GSTValue) || 0;
                                const igst = baseAmount * gstRate / 100;

                                CustomerData.IGST = igst;
                                CustomerData.GrandTotal = baseAmount + igst;

                            } else {

                                CustomerData.GrandTotal = baseAmount;
                            }

                            //  Due
                            CustomerData.DueAmount = CustomerData.PaymentPaid ?
                                CustomerData.GrandTotal - CustomerData.PaymentPaid :
                                CustomerData.GrandTotal;

                            //  Assign back (important)
                            CustomerData.AllSelectedFacilities = facilityItems;

                            //  Refresh
                            that.getView().getModel("CustomerData").refresh(true);

                            that.call = false;

                            that.onSaveBooking1();

                        } else {

                                 facilityItems.forEach(item => {
                            if (item.UnitText === "Unit Price" || item.UnitText === "Package Price") {
                            if (item.FacilityChargeType === "Entire Booking") 
                            {
                                item.EndDate = Bookingdata.EndDate;
                                item.StartDate = Bookingdata.StartDate;

                                       
                            }
                           CustomerData.AllSelectedFacilities = facilityItems;
                            //  Refresh
                            that.getView().getModel("CustomerData").refresh(true);
                           }
                            })

                            that.call = true;
                            that.onSaveBooking1();
                        }
                    }
                }
                );

                return;
            }

              if (facilitiesNotFullBooking.length > 0 && this.continue === true) {

    var that = this;

    const facilityNames = [
        ...new Set(
            facilitiesNotFullBooking
                .map(item => item.FacilityName || item.Name || "Facility")
                .filter(Boolean)
        )
    ].join(", ");

  
    sap.m.MessageBox.information(
            this.i18nModel.getText("facilitiesNotAvailableAllDays",[facilityNames]
    ),
        {
            actions: [
                "Extend Days",
                "Continue"
            ],

            emphasizedAction: "Extend Days",
            styleClass: "myUnifiedBtn",

            onClose: function (oAction) {

                if (oAction === "Extend Days") {

    // ---------------------------------------------------------
    // Booking Start Date and End Date
    // ---------------------------------------------------------
    let bookingStartDate = that._parseDate(Bookingdata.StartDate);
    let bookingEndDate = that._parseDate(Bookingdata.EndDate);

    if (!bookingStartDate || !bookingEndDate) {
        sap.m.MessageToast.show(this.i18nModel.getText("InvalidStartDateorEndDate"));
        return;
    }

    // Start Date cannot be greater than End Date
    if (bookingStartDate > bookingEndDate) {
        sap.m.MessageToast.show(this.i18nModel.getText("StartDatecannotbegreaterthanEndDate"));
        return;
    }


    // ---------------------------------------------------------
    // Facility Items
    // ---------------------------------------------------------
    let facilityItems = CustomerData.AllSelectedFacilities || [];

    let totalFacilityPrice = 0;



    let diffTime = bookingEndDate - bookingStartDate;

 

     let diffDays = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));



    facilityItems.forEach(item => {

        let oSelectedFacility = aFacilities.find(f =>
            f.FacilityName === item.FacilityName
        );

        let unit = (item.UnitText || "").toLowerCase();

        let price = Number(item.Price || 0);

        let quantity = Number(item.quantity || 1);

        let total = 0;


     

        item.StartDate = Bookingdata.StartDate;
        item.EndDate = Bookingdata.EndDate;


        if (unit === "per day") {

            total =
                quantity *
                diffDays *
                price;

            item.TotalDays = diffDays;

        }

        else if (unit === "per hour") {

            let totalHour =
                Number(item.TotalHour || 0);

            total =
                quantity *
                totalHour *
                price *
                diffDays;

            item.TotalDays = diffDays;

        }



        else if (unit === "per month") {

            let startYear =
                bookingStartDate.getFullYear();

            let startMonth =
                bookingStartDate.getMonth();

            let startDay =
                bookingStartDate.getDate();


            let endYear =
                bookingEndDate.getFullYear();

            let endMonth =
                bookingEndDate.getMonth();

            let endDay =
                bookingEndDate.getDate();


            let months =
                (endYear - startYear) * 12 +
                (endMonth - startMonth);


            // Include current month when end day
            // reaches or passes start day
            if (endDay >= startDay) {
                months++;
            }


            months = Math.max(1, months);


            total =
                quantity *
                months *
                price;


            item.TotalMonths = months;

        }


        // =====================================================
        // PER YEAR
        // =====================================================

        else if (unit === "per year") {

            let startYear =
                bookingStartDate.getFullYear();

            let startMonth =
                bookingStartDate.getMonth();

            let startDay =
                bookingStartDate.getDate();


            let endYear =
                bookingEndDate.getFullYear();

            let endMonth =
                bookingEndDate.getMonth();

            let endDay =
                bookingEndDate.getDate();


            let years =
                endYear - startYear;


            if (
                endMonth > startMonth ||
                (
                    endMonth === startMonth &&
                    endDay >= startDay
                )
            ) {
                years++;
            }


            years = Math.max(1, years);


            total =
                quantity *
                years *
                price;


            item.TotalYears = years;

        }


        // =====================================================
        // UNIT PRICE / PACKAGE PRICE
        // =====================================================

        else if (
            unit === "unit price" ||
            unit === "package price"
        ) {

            // Entire Booking
            if (
                item.FacilityChargeType === "Entire Booking"
            ) {

                total = price;

            } else {

                // PERSON_QTY
                if (
                    oSelectedFacility?.MinimumQty &&
                    item.SelectionMode === "PERSON_QTY"
                ) {

                    total =
                        price *
                        diffDays;

                }

                // QTY
                else if (
                    oSelectedFacility?.SelectionMode === "QTY" &&
                    oSelectedFacility?.UnitPrice !== "0"
                ) {

                    total =
                        price *
                        quantity;

                }

                // Normal calculation
                else {

                    total =
                        price *
                        quantity *
                        diffDays;
                }
            }
        }


        // =====================================================
        // COUPON DISCOUNT
        // =====================================================

        let couponDiscount =
            Number(item.CouponDiscount || 0);


        item.TotalAmount =
            Math.max(
                0,
                total - couponDiscount
            );


        totalFacilityPrice +=
            Number(item.TotalAmount || 0);

    });


    // =========================================================
    // Update Facility Total
    // =========================================================

    CustomerData.TotalFacilityPrice =
        totalFacilityPrice;


    // =========================================================
    // Base Amount
    // =========================================================

    let rentPrice =
        Number(CustomerData.RentPrice || 0);

    let discount =
        Number(CustomerData.Discount || 0);


    let baseAmount =
        rentPrice +
        totalFacilityPrice -
        discount;


    baseAmount = Math.max(0, baseAmount);


    // =========================================================
    // GST
    // =========================================================

    let gstRate =
        Number(CustomerData.GSTValue || 0);


    if (CustomerData.GSTType === "CGST/SGST") {

        let totalGST =
            baseAmount *
            gstRate /
            100;

        let halfGST =
            totalGST / 2;


        CustomerData.CGST =
            halfGST;

        CustomerData.SGST =
            halfGST;

        CustomerData.IGST =
            0;


        CustomerData.GrandTotal =
            baseAmount +
            totalGST;

    }

    else if (CustomerData.GSTType === "IGST") {

        let igst =
            baseAmount *
            gstRate /
            100;


        CustomerData.IGST =
            igst;

        CustomerData.CGST =
            0;

        CustomerData.SGST =
            0;


        CustomerData.GrandTotal =
            baseAmount +
            igst;

    }

    else {

        CustomerData.CGST = 0;
        CustomerData.SGST = 0;
        CustomerData.IGST = 0;

        CustomerData.GrandTotal =
            baseAmount;
    }


    // =========================================================
    // Due Amount
    // =========================================================

    let paymentPaid =
        Number(CustomerData.PaymentPaid || 0);


    CustomerData.DueAmount =
        CustomerData.GrandTotal -
        paymentPaid;


    // =========================================================
    // Assign Facilities Back
    // =========================================================

    CustomerData.AllSelectedFacilities =
        facilityItems;


    // =========================================================
    // Refresh Model
    // =========================================================

    that.getView()
        .getModel("CustomerData")
        .refresh(true);


        that.continue = false;



    // =========================================================
    // Save
    // =========================================================

    that.onSaveBooking1();
} else if (oAction === "Continue") {

                    // Continue without changing facility dates
                    that.continue = false;

                    that.onSaveBooking1();
                }
            }
        }
    );

    return;
}


            var aDraftData = this.getView().getModel("DraftModel") ? this.getView().getModel("DraftModel").getData() : "";

            delete aDraftData.Documents

            var aDraftData = [aDraftData]


            // Collect all MemberIDs from DraftModel
            var aDraftMemberIds = aDraftData.map(function (item) {
                return item.MemberID;
            });

            const aMembers = CustomerData.Documents || [];

            // Primary member first
            const primaryMember = aMembers.find(m => m.IsPrimary);

            // Remaining members
            const otherMembers = aMembers.filter(m => !m.IsPrimary);

            // Create comma-separated MemberIDs
            const SelectedmemberIds = [
                ...(primaryMember ? [primaryMember.MemberID] : []),
                ...otherMembers.map(m => m.MemberID)
            ].join(",");

            this.getBusyDialog()


            const pdfBase64 = await this.onGeneratePDF();

            var Payload = {
                "CustomerName": primaryMember ? primaryMember.MemberName : otherMembers[0].MemberName ? otherMembers[0].MemberName : Bookingdata.CustomerName,
                "UserID": CustomerData.UserID,
                "MobileNo": Bookingdata.MobileNo,
                "Gender": primaryMember ? primaryMember.Gender : otherMembers[0].Gender ? otherMembers[0].Gender : Bookingdata.Gender,
                "DateOfBirth": Bookingdata.DateOfBirth.split('/').reverse().join('-'),
                "CustomerEmail": Bookingdata.CustomerEmail,
                "Country": Bookingdata.Country,
                "State": Bookingdata.State,
                "City": Bookingdata.City,
                "STDCode": Bookingdata.STDCode,
                "Salutation": primaryMember ? primaryMember.Salutation : otherMembers[0].Salutation ? otherMembers[0].Salutation : Bookingdata.Salutation,
                "PermanentAddress": Bookingdata.Address,
                "Area": CustomerData.BranchName,
                "PropertyType": CustomerData.PropertyType,
                "PropertySTD": CustomerData.PropertySTD,
                "PropertyMobileNo": CustomerData.PropertyMobileNo,
                "PropertyEmail": CustomerData.PropertyEmail,
                "EditedSections": editedSections,
                "LoginName": this.getOwnerComponent().getModel("LoginModel").getData().UserName || "",
                "Message":this.sMessage,
                "pdfAttachment": {
                    "fileName": "BookingVoucher.pdf",
                    "mimeType": "application/pdf",
                    "content": pdfBase64
                },
                "Booking": [{
                    "BookingDate": this._formatDate(CustomerData.BookingDate), // current date
                    "CustomerName": primaryMember ? primaryMember.MemberName : otherMembers[0].MemberName ? otherMembers[0].MemberName : Bookingdata.CustomerName,
                    "RentPrice": CustomerData.GrandTotal,
                    "PropertyType": CustomerData.PropertyType,
                    "NoOfPersons": CustomerData.AllMembers.length,
                    "StartDate": Bookingdata.StartDate.split('/').reverse().join('-'),
                    "EndDate": Bookingdata.EndDate.split('/').reverse().join('-'),
                    "PaymentType": paymentMap[unit] || Bookingdata.UnitText, // fallback
                    "BedType": Bookingdata.BedTypeName,
                    "RoomPrice": CustomerData.OrginalRentPrice,
                    "Discount": CustomerData.Discount || 0,
                    "CouponCode": Bookingdata.CouponCode,
                    "TotalRoomprice": CustomerData.RentPrice,
                    "MemberID": SelectedmemberIds,
                    "AdminUpdated": "YES",
                    "Status": CustomerData.Status,
                    "BookingID": CustomerData.BookingID,
                    "Currency": CustomerData.Currency
                }],
                "FacilityItems": CustomerData.AllSelectedFacilities.map(item => {
                    // Normalize UnitText for facility as well
                    var itemUnit = item.UnitText ? item.UnitText.trim().toLowerCase() : "";
                    return {
                        FacilityID: item.FacilityID,
                        FacilityName: item.FacilityName,
                        FacilitiPrice: item.TotalAmount,
                        StartDate: item.StartDate.split('/').reverse().join('-'),
                        EndDate: item.EndDate.split('/').reverse().join('-'),
                        UnitText: paymentMap[itemUnit] || item.UnitText,
                        Quantity: item.quantity,
                        SelectionMode: item.SelectionMode || "",
                        FacilityChargeType: item.FacilityChargeType,
                        MemberName: item.MemberName || "",
                        TotalHour: item.TotalHour,
                        BookingID: CustomerData.BookingID,
                        Currency: item.Currency,
                        StartTime: item.StartTime,
                        EndTime: item.EndTime,
                        BasicFacilityPrice: item.Price,
                        CouponCode: item.CouponCode || "",
                        CouponDiscount: item.CouponDiscount || "0.00",
                        MemberID: item.MemberID
                    };
                }),
                "Documents": CustomerData.Documents
                    .filter(function (item) {
                        // Skip if MemberID exists in DraftModel
                        return (
                            !aDraftMemberIds.includes(item.MemberID) &&
                            item.FileName
                        );
                    })
                    .map(function (item) {
                        return {
                            DocumentID: item.DocumentID,
                            DocumentType: item.DocumentType,
                            FileName: item.FileName,
                            FileType: item.FileType,
                            File: item.File,
                            UserID: CustomerData.UserID,
                            MemberID: item.MemberID
                        };
                    })
            };



            this.MemberID = SelectedmemberIds


            if (this.flag === true && this.index !== 0) {
                var PaymentPayload = {
                    "BookingID": CustomerData.BookingID,
                    "CustomerName": Bookingdata.CustomerName,
                    "Date": new Date().toISOString().split('T')[0],
                    "Amount": oHostelModel.getProperty("/PerMonthNoPerson"),
                    "PaymentType": oHostelModel.getProperty("/PaymentType"), // fallback to original if mapping not found
                    "BankTransactionID": sap.ui.getCore().byId("idTransactionID1").getValue() || "",
                    "Currency": CustomerData.Currency || "INR",
                    "BranchCode": CustomerData.BranchCode || "",
                    "BranchName": CustomerData.BranchName || "",

                }


                this.ajaxCreateWithJQuery("HM_PaymentDetail", {
                    data: PaymentPayload,

                })
            }
            // Send payload
            this.getBusyDialog();


            this.ajaxUpdateWithJQuery("HM_Customer", {
                data: [Payload],
                filters: {
                    BookingID: CustomerData.BookingID
                }
            })
                .then(async () => {

                    // Refresh models
                    await this.AD_onSearch("false");
                    if (this.PP_Dialog) {
                        this.PP_Dialog.close();
                    }
                    this.flag = false


                    sap.m.MessageToast.show(this.i18nModel.getText("bookingSavedSuccessfully"));

                    this.getView().getModel("VisibleModel").setProperty("/visible", false);
                    this.byId("idMonthYearSelect").setVisible(false);
                }).catch(err => {
                    sap.m.MessageToast.show(this.i18nModel.getText("errorSavingBooking"));
                    console.error(err);
                });
        },
        onTransactionIDChange: function (oEvent) {
            const oInput = oEvent.getSource();
            utils._LCvalidateMandatoryField(oEvent);
            if (oInput.getValue() === "") oInput.setValueState("None");
        },
        onSubmitPress: function () {
            const oPaymentModel = this.getView().getModel("PaymentModel");
            const paymentType = oPaymentModel.getProperty("/PaymentType");
            const isPayOnCheckIn = paymentType === "PayOnCheckIn";

            if (!isPayOnCheckIn) {
                const isMandatoryValid = (
                    utils._LCvalidateMandatoryField(sap.ui.getCore().byId("idTransactionID1"), "ID") &&
                    utils._LCvalidateDate(sap.ui.getCore().byId("idPaymentDate1"), "ID")
                );

                if (!isMandatoryValid) {
                    MessageToast.show(this.i18nModel.getText("fillMandatoryFields"));
                    return;
                }
            }
            this.flag = true
            this.onSaveBooking();

        },
        onPaymentClose: function () {
            this.flag = false
            this.call = false
            if (this.PP_Dialog) {
                this.PP_Dialog.close();
            }
        },
        oneditsavebooking: function (Payload) {
            var CustomerData = this.getView().getModel("CustomerData").getData();

            this.getBusyDialog()
            this.ajaxUpdateWithJQuery("HM_Customer", {
                data: [Payload],
                filters: {
                    BookingID: CustomerData.BookingID
                }
            })
                .then(() => {


                    // Refresh models
                    this.AD_onSearch();
                    sap.m.MessageToast.show(this.i18nModel.getText("bookingSavedSuccessfully"));

                    this.getView().getModel("VisibleModel").setProperty("/visible", false);
                    this.byId("idMonthYearSelect").setVisible(false);
                })
                .catch(err => {
                    sap.m.MessageToast.show(this.i18nModel.getText("errorSavingBooking"));
                    console.error(err);
                });
        },

        onPressCancelBooking: async function (oEvent) {
           await this.AD_onSearch()
            var oHostelModel = this.getView().getModel("CustomerData");
            var oLoginModel = this.getOwnerComponent().getModel("LoginModel").getData();
            var oData = oHostelModel.getData();
            var that = this;

            sap.m.MessageBox.confirm(
                this.i18nModel.getText("AreyousureyouwanttocancelthisBooking"), {
                title: "Confirm Cancellation",
                icon: sap.m.MessageBox.Icon.WARNING,
                actions: [sap.m.MessageBox.Action.YES, sap.m.MessageBox.Action.NO],
                styleClass: "myUnifiedBtn",
                onClose: async function (oAction) {
                    if (oAction !== sap.m.MessageBox.Action.YES) {
                        return;
                    }

                    try {
                        var today = new Date();
                        var sCancelDate = today.toISOString().split("T")[0]; // YYYY-MM-DD

                        that.getBusyDialog()


                        const pdfBase64 = await that.onGeneratePDF("Cancelled");


                        //------ Booking Payload including Status and CancelDate ------
                        const bookingData = [{
                            BookingDate: new Date(oData.BookingDate).toISOString().split('T')[0],
                            BookingID: oData.BookingID,
                            RentPrice: oData.GrandTotal ? oData.GrandTotal.toString() : "0",
                            NoOfPersons: oData.noofperson || 1,
                            StartDate: oData.StartDate ? oData.StartDate.split("/").reverse().join("-") : "",
                            EndDate: oData.EndDate ? oData.EndDate.split("/").reverse().join("-") : "",
                            Status: "Cancelled", // UPDATED
                            CancelDate: sCancelDate, // UPDATED
                            PaymentType: oData.PaymentType || "",
                            BedType: oData.BedType || "",
                            Currency: oData.Currency || ""

                        }];

                        //------ Facility Payload ------
                        const facilityData = [];
                        if (oData.AllSelectedFacilities?.length > 0) {
                            oData.AllSelectedFacilities.forEach(fac => {
                                facilityData.push({
                                    FacilityName: fac.FacilityName,
                                    FacilitiPrice: fac.Price,
                                    StartDate: oData.StartDate ? oData.StartDate.split("/").reverse().join("-") : "",
                                    EndDate: oData.EndDate ? oData.EndDate.split("/").reverse().join("-") : "",
                                });
                            });
                        }

                        //------ Final Payload ------
                        const personData = [{
                            Salutation: oData.Salutation || "",
                            CustomerName: oData.CustomerName || "",
                            UserID: oData.UserID || "",
                            STDCode: oData.STDCode || "",
                            MobileNo: oData.MobileNo || "",
                            Gender: oData.Gender || "",
                            DateOfBirth: oData.DateOfBirth ? oData.DateOfBirth.split("/").reverse().join("-") : "",
                            CustomerEmail: oData.CustomerEmail || "",
                            Country: oData.Country || "",
                            State: oData.State || "",
                            City: oData.City || "",
                            PermanentAddress: oData.Address || "",
                            Booking: bookingData, // Making sure included
                            FacilityItems: facilityData,
                            Area: oData.BranchName || "",
                            PropertySTD: oData.PropertySTD || "",
                            PropertyMobileNo: oData.PropertyMobileNo || "",
                            PropertyEmail: oData.PropertyEmail || "",
                            PropertyType: oData.PropertyType,
                            LoginName: oLoginModel.UserName || "",
                            "pdfAttachment": {
                                "fileName": "BookingVoucher.pdf",
                                "mimeType": "application/pdf",
                                "content": pdfBase64
                            },
                        }];

                        const custid = oData.BookingID; // FIXED

                        await that.ajaxUpdateWithJQuery("HM_Customer", {
                            data: personData,
                            filters: {
                                BookingID: custid
                            }
                        });

                        // await that.AD_onSearch();
                        that.getView().getModel("CustomerData").setProperty("/Status", "Cancelled")
                        that.getView().getModel("VisibleModel").setProperty("/visible", false);
                        that.byId("idMonthYearSelect").setVisible(false);
                        sap.m.MessageToast.show(that.i18nModel.getText("bookingCancelledSuccessfully"));

                        // Hide Extra Buttons after Cancel
                        that.byId("idedit")?.setVisible(false);
                        that.byId("idcancel")?.setVisible(false);
                        that.closeBusyDialog()


                    } catch (err) {
                        that.closeBusyDialog()
                        sap.m.MessageToast.show(err.message || err.responseText);
                    } finally { }
                }
            }
            );
        },

        onFacilityFileChange: function (oEvent) {
            var oFileUploader = oEvent.getSource();
            var aFiles = oEvent.getParameter("files"); // selected files
            var oCustomerModel = this.getView().getModel("CustomerData");
            var DocumentType = this.getView().getModel("Bookingmodel").getData().DocumentType;
            var ProofType = sap.ui.getCore().byId("idProofType").getSelectedKey();
            var aDocs = oCustomerModel.getProperty("/Documents") || [];
            var MemberID = sap.ui.getCore().byId("Membername").getSelectedKey();
            var MemberName = sap.ui.getCore().byId("Membername").getSelectedItem()?.getText();

            if (!MemberID) {
                sap.m.MessageToast.show(this.i18nModel.getText("Plase select Member Name first"));
                oFileUploader.clear();
                return;
            }

            aDocs.find((item) => {
                if (item.DocumentType?.replace(/\s+/g, '').toLowerCase() === DocumentType?.replace(/\s+/g, '').toLowerCase()) {
                    sap.m.MessageToast.show(this.i18nModel.getText("documentAlreadyUploaded", [DocumentType]));
                    oFileUploader.clear();
                    return;
                }
            })

            if (!ProofType) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseSelectDocumentTypeFirst"));
                oFileUploader.clear();
                return;
            }

            if (!aFiles || aFiles.length === 0) {
                return;
            }
            aFiles = Array.from(aFiles);
            const MAX_SIZE = 2 * 1024 * 1024;

            aFiles.forEach(file => {
                if (file.size > MAX_SIZE) {
                    sap.m.MessageToast.show(this.i18nModel.getText("fileExceedsLimit", [file.name]));
                    return; // skip this file
                }
                var reader = new FileReader();

                reader.onload = (e) => {
                    var sBase64 = e.target.result.split(",")[1]; // file base64 string
                    var isDuplicate = aDocs.some(doc => doc.FileName === file.name);

                    if (isDuplicate) {
                        sap.m.MessageToast.show(this.i18nModel.getText("fileAlreadyUploaded", [file.name]));
                        return;
                    }
                    // Push new document into table array
                    aDocs.push({
                        DocumentType: DocumentType,
                        MemberID: MemberID,
                        MemberName: MemberName,
                        FileName: file.name,
                        FileType: file.type,
                        File: sBase64 // store file content if needed
                    });

                    oCustomerModel.setProperty("/Documents", aDocs);
                    oCustomerModel.refresh(true)
                };

                // Read file as Base64
                reader.readAsDataURL(file);
            });
            this.UD_Dialog.close();
        },

   
onDocumentDelete: function (oEvent) {

    var oModel = this.getView().getModel("CustomerData");

    var aDocs = oModel.getProperty("/Documents") || [];

    var oItem = oEvent.getParameter("listItem");
    var oCtx = oItem.getBindingContext("CustomerData");
    var oDoc = oCtx.getObject();

    // Get previous members before deletion
    var aOldMembers = oModel.getProperty("/AllMembers") || [];

    // Remove only the selected local document
    aDocs = aDocs.filter(function (doc) {
        return !(
            doc.MemberID === oDoc.MemberID &&
            doc.DocumentName === oDoc.DocumentName &&
            doc.FileName === oDoc.FileName
        );
    });

    // Update Documents
    oModel.setProperty("/Documents", aDocs);

    // Get all MemberIDs present in remaining documents
    var memberIds = new Set(aDocs.map(doc => doc.MemberID));

    // Keep only members whose MemberID exists in Documents
    var aCurrentMembers = aOldMembers.filter(function (member) {
        return memberIds.has(member.MemberID);
    });

    // Find removed members
    var aPreviousMembers = aOldMembers.filter(oldMember =>
        !aCurrentMembers.some(currentMember =>
            currentMember.MemberID === oldMember.MemberID
        )
    );

    // Find newly added members (normally empty during deletion)
    var aAddedMembers = aCurrentMembers.filter(currentMember =>
        !aOldMembers.some(oldMember =>
            oldMember.MemberID === currentMember.MemberID
        )
    );

    // Check whether members changed
    var bMembersChanged =
        aPreviousMembers.length > 0 || aAddedMembers.length > 0;

    if (bMembersChanged) {

        var sOldNames = aOldMembers
            .map(member => member.Name)
            .join(", ");

        var sNewNames = aCurrentMembers
            .map(member => member.Name)
            .join(", ");

        this.sMessage = "Booking details modified and Members " + sOldNames +
            " has been changed to " +
            (sNewNames || "No members");
    }

    // Store removed members
    oModel.setProperty("/PreviousMembers", aPreviousMembers);

    // Update current members
    oModel.setProperty("/AllMembers", aCurrentMembers);

    oModel.refresh(true);

    sap.m.MessageToast.show(
        this.i18nModel.getText("documentRemoved")
    );

},


        onFileNameLinkPress: async function (oEvent) {

            function autoDecodeBase64(b64) {

                if (!b64) {
                    return "";
                }

                b64 = b64.replace(/\s/g, "");

                let current = b64;

                for (let i = 0; i < 10; i++) {

                    // Already detected actual file
                    if (
                        current.startsWith("iVB") ||     // PNG
                        current.startsWith("/9j") ||     // JPG
                        current.startsWith("JVBER")      // PDF
                    ) {
                        return current;
                    }

                    try {

                        const decoded = atob(current);

                        // PDF raw bytes
                        if (decoded.startsWith("%PDF")) {
                            return current;
                        }

                        // PNG raw bytes
                        if (decoded.charCodeAt(0) === 137) {
                            return current;
                        }

                        // JPEG raw bytes
                        if (
                            decoded.charCodeAt(0) === 255 &&
                            decoded.charCodeAt(1) === 216
                        ) {
                            return current;
                        }

                        // Continue decoding next layer
                        current = decoded.replace(/\s/g, "");

                    } catch (e) {
                        break;
                    }
                }

                return current;
            }

            const oDoc = oEvent.getSource()
                .getBindingContext("CustomerData")
                ?.getObject();

            if (!oDoc || !(oDoc.FileContent || oDoc.File)) {
                sap.m.MessageToast.show(this.i18nModel.getText("nodocfound"));
                return;
            }

            const sBase64 = autoDecodeBase64(oDoc.FileContent || oDoc.File);

            let sMimeType = "application/octet-stream";
            let isPDF = false;

            if (sBase64.startsWith("iVB") || sBase64.includes("image/png")) {
                sMimeType = "image/png";
            } else if (sBase64.startsWith("/9j") || sBase64.includes("image/jpeg")) {
                sMimeType = "image/jpeg";
            } else if (sBase64.startsWith("JVBER") || sBase64.includes("application/pdf")) {
                sMimeType = "application/pdf";
                isPDF = true;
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

            /* ================= IMAGE PREVIEW ================= */

            if (sMimeType.startsWith("image/")) {
                const sImageSrc = sBase64.includes("data:") ? sBase64 : `data:${sMimeType};base64,${sBase64}`;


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
            /* ================= PDF PREVIEW ================= */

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
                    oLink.download = oDoc.FileName;
                    document.body.appendChild(oLink);
                    oLink.click();
                    document.body.removeChild(oLink);

                    MessageToast.show(this.i18nModel.getText("fileDownloaded"));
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
            sap.m.MessageToast.show(this.i18nModel.getText("Previewnotsupported"));
        },
        onDownloadPreview: function () {

            if (!this._sPreviewBase64) {

                MessageToast.show(
                    this.i18nModel.getText("Nofileavailablefordownload")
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
        AD_onOpenCouponValueHelp: async function () {
            var oCustomerDataModel = this.getView().getModel("CustomerData");
            var oBookingModel = this.getView().getModel("Bookingmodel");
            var sBranchCode = oCustomerDataModel.getProperty("/BranchCode");
            var oBookingDate = new Date(oCustomerDataModel.getProperty("/BookingDate") || Date.now());
            var sOriginalCouponCode = String(oBookingModel.getProperty("/OriginalCouponCode") || "").trim();

            if (isNaN(oBookingDate.getTime())) {
                oBookingDate = new Date();
            }
            oBookingDate.setHours(0, 0, 0, 0);

            if (!this.AD_CouponDialog) {
                this.AD_CouponDialog = sap.ui.xmlfragment(
                    "sap.ui.com.project1.fragment.ShowCoupon",
                    this
                );
                this.getView().addDependent(this.AD_CouponDialog);
            }

            this.getBusyDialog();

            try {
                var oResponse = await this.ajaxReadWithJQuery("HM_CouponBookingCount", {
                    Status: "Active",
                    BranchCode: sBranchCode
                });
                var aCoupons = Array.isArray(oResponse.data) ? oResponse.data : [oResponse.data];
                var aFilteredCoupons = aCoupons.filter(function (oCoupon) {
                    if (!oCoupon) {
                        return false;
                    }

                    var bIsOriginalCoupon = sOriginalCouponCode &&
                        String(oCoupon.CouponCode || "").trim().toUpperCase() ===
                        sOriginalCouponCode.toUpperCase();

                    if (bIsOriginalCoupon) {
                        return true;
                    }

                    var oCouponStartDate = new Date(oCoupon.StartDate);
                    var oCouponEndDate = new Date(oCoupon.EndDate);

                    oCouponStartDate.setHours(0, 0, 0, 0);
                    oCouponEndDate.setHours(23, 59, 59, 999);

                    return oBookingDate >= oCouponStartDate &&
                        oBookingDate <= oCouponEndDate;
                });

                this.getView().setModel(
                    new JSONModel(aFilteredCoupons),
                    "ShowCouponDetails"
                );
                this.AD_CouponDialog.open();
            } finally {
                this.closeBusyDialog();
            }
        },

        SC_onVHDPick: function (oEvent) {
            var oSelectedCoupon = oEvent.getSource()
                .getBindingContext("ShowCouponDetails")
                .getObject();

            this.getView().getModel("Bookingmodel")
                .setProperty("/CouponCode", oSelectedCoupon.CouponCode);
            this.AD_CouponDialog.close();
            this.onApplyCoupon();
        },

        SC_onVHDClose: function () {
            this.AD_CouponDialog.close();
        },

        _restoreOriginalBookingCoupon: function (sOriginalCouponCode, vOriginalDiscount) {
            var oCustomerDataModel = this.getView().getModel("CustomerData");
            var oBookingModel = this.getView().getModel("Bookingmodel");
            var oCustomerData = oCustomerDataModel.getData();
            var fSubtotalBeforeDiscount = Number(oCustomerData.RentPrice || 0) +
                Number(oCustomerData.TotalFacilityPrice || 0);
            var fDiscount = Math.min(
                Number(vOriginalDiscount || 0),
                fSubtotalBeforeDiscount
            );
            var fSubtotal = fSubtotalBeforeDiscount - fDiscount;
            var fTax = fSubtotal * Number(oCustomerData.GSTValue || 0) / 100;
            var fGrandTotal = fSubtotal;

            oCustomerData.CouponCode = sOriginalCouponCode;
            oCustomerData.Discount = fDiscount.toFixed(2);
            oCustomerData.SubTotal = fSubtotal;

            if (oCustomerData.GSTType === "CGST/SGST") {
                oCustomerData.CGST = fTax;
                oCustomerData.SGST = fTax;
                fGrandTotal += fTax * 2;
            } else if (oCustomerData.GSTType === "IGST") {
                oCustomerData.IGST = fTax;
                fGrandTotal += fTax;
            }

            oCustomerData.GrandTotal = fGrandTotal;
            oCustomerData.DueAmount = fGrandTotal - Number(oCustomerData.PaymentPaid || 0);

            oBookingModel.setProperty("/CouponCode", sOriginalCouponCode);
            oCustomerDataModel.refresh(true);
            this.getView().getModel("VisibleModel").setProperty("/IsCouponApplied", true);
            MessageToast.show(this.i18nModel.getText("couponAppliedSuccessfully"));
        },

        _rejectBookingCoupon: function (sMessage) {
            this.oncancelCoupon();
            MessageToast.show(sMessage);
        },

        onApplyCoupon: async function () {
            var oCustomerData = this.getView().getModel("CustomerData").getData();
            var Bookingmodel = this.getView().getModel("Bookingmodel").getData();

            var sEnteredCode = (Bookingmodel.CouponCode ||
                this.getView().byId("couponInput").getValue() || "").trim();

            if (!sEnteredCode) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseEnterCouponCode"));
                return;
            }

            if (oCustomerData.CouponCode === sEnteredCode) {
                sap.m.MessageToast.show(this.i18nModel.getText("couponAlreadyApplied"));
                return;
            }

            var sOriginalCouponCode = String(
                Bookingmodel.OriginalCouponCode || oCustomerData.OriginalCouponCode || ""
            ).trim();
            var bIsOriginalCoupon = sOriginalCouponCode &&
                sEnteredCode.toUpperCase() === sOriginalCouponCode.toUpperCase();

            if (bIsOriginalCoupon) {
                this._restoreOriginalBookingCoupon(
                    sOriginalCouponCode,
                    Bookingmodel.OriginalCouponDiscount ?? oCustomerData.OriginalCouponDiscount
                );
                return;
            }

            const filter = {
                CouponCode: sEnteredCode,
                Status: "Active"
            };

            try {

                this.getBusyDialog();

                let oData = await this.ajaxReadWithJQuery("HM_CouponBookingCount", filter);

                var aCoupon = Array.isArray(oData.data) ? oData.data : [oData.data];

                var oCoupon = aCoupon.find(c =>
                    String(c.CouponCode || "").trim() === sEnteredCode && c.BranchCode === oCustomerData.BranchCode
                );

                // Coupon exists
                if (!oCoupon) {
                    this._rejectBookingCoupon(this.i18nModel.getText("invalidCouponCode"));
                    return;
                }

                // Status validation
                if (String(oCoupon.Status || "").trim() !== "Active") {
                    this._rejectBookingCoupon(this.i18nModel.getText("couponnotActive"));
                    return;
                }

                // Usage count validation
                if (Number(oCoupon.couponUsedCount || 0) >= Number(oCoupon.MaxUses || 0)) {
                    this._rejectBookingCoupon(this.i18nModel.getText("couponCannotApplied"));
                    return;
                }

                // Branch validation
                if (
                    String(oCoupon.BranchCode || "").trim() &&
                    String(oCoupon.BranchCode || "").trim() !==
                    String(oCustomerData.BranchCode || "").trim()
                ) {
                    this._rejectBookingCoupon(
                        this.i18nModel.getText("thiscouponnotAvailableforthisBranch")
                    );
                    return;
                }

                // Expiry validation
                if (this._isCouponExpired(oCoupon.EndDate)) {
                    this._rejectBookingCoupon(this.i18nModel.getText("Couponisexpired"));
                    return;
                }

                // Not started validation
                if (this._isCouponNotStarted(oCoupon.StartDate)) {
                    this._rejectBookingCoupon(this.i18nModel.getText("Couponisnotactiveyet"));
                    return;
                }

                // Booking date validation
                var aCouponBookingDateReasons =
                    this._getCouponBookingDateReasons(oCoupon);

                if (aCouponBookingDateReasons.length > 0) {
                    this._rejectBookingCoupon(
                        this.i18nModel.getText("couponnotValidforSelectedDates")
                    );
                    return;
                }

                // Subtotal
                var subtotal =
                    Number(oCustomerData.RentPrice || 0) +
                    Number(oCustomerData.TotalFacilityPrice || 0);

                // Minimum order validation
                if (subtotal < Number(oCoupon.MinOrderValue || 0)) {
                    this._rejectBookingCoupon(
                        this.i18nModel.getText("couponMinimumValue", [oCoupon.MinOrderValue])
                    );
                    return;
                }

                this.originalDis = oCustomerData.Discount;
                this.CouponDiscount = oCoupon.DiscountValue;

                var discountAmount = 0;
                var newSubtotal = 0;

                // Discount calculation
                if (
                    String(oCoupon.DiscountType || "")
                        .trim()
                        .toLowerCase() === "percentage"
                ) {

                    discountAmount =
                        subtotal * (Number(oCoupon.DiscountValue || 0) / 100);

                    if (
                        Number(oCoupon.UptoValue || 0) > 0 &&
                        discountAmount > Number(oCoupon.UptoValue || 0)
                    ) {
                        discountAmount = Number(oCoupon.UptoValue || 0);
                    }

                } else {

                    discountAmount = Number(oCoupon.DiscountValue || 0);
                }

                // Prevent excess discount
                discountAmount = Math.min(discountAmount, subtotal);

                newSubtotal = subtotal - discountAmount;

                // Update Model
                oCustomerData.Discount = discountAmount.toFixed(2);
                oCustomerData.SubTotal = newSubtotal;
                oCustomerData.CouponCode = sEnteredCode;

                let grandTotal;
                let cgst;
                let sgst;
                let igst;

                if (oCustomerData.GSTType === "CGST/SGST") {
                    cgst = newSubtotal * oCustomerData.GSTValue / 100;
                    sgst = newSubtotal * oCustomerData.GSTValue / 100;
                    oCustomerData.CGST = cgst;
                    oCustomerData.SGST = sgst;
                    grandTotal = newSubtotal + cgst + sgst;

                } else if (oCustomerData.GSTType === "IGST") {
                    igst = newSubtotal * Number(oCustomerData.GSTValue) / 100;

                    oCustomerData.IGST = igst;
                    grandTotal = newSubtotal + igst;

                } else {
                    grandTotal = newSubtotal;
                }
                oCustomerData.GrandTotal = grandTotal;
                oCustomerData.DueAmount = grandTotal - (oCustomerData.PaymentPaid || 0);



                this.getView().getModel("CustomerData").refresh(true);

                this.getView().getModel("VisibleModel").setProperty("/IsCouponApplied", true);

                sap.m.MessageToast.show(this.i18nModel.getText("couponAppliedSuccessfully"));

            } catch (oError) {
                sap.m.MessageToast.show("Error applying coupon");
            } finally {
                this.closeBusyDialog();
            }
        },

        _isCouponExpired: function (sEndDate) {

            if (!sEndDate) {
                return false;
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const endDate = new Date(sEndDate);
            endDate.setHours(0, 0, 0, 0);

            return endDate < today;
        },

        _isCouponNotStarted: function (sStartDate) {

            if (!sStartDate) {
                return false;
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const startDate = new Date(sStartDate);
            startDate.setHours(0, 0, 0, 0);

            return startDate > today;
        },

        _getCouponBookingDateReasons: function (oCoupon) {
            const bookingDate = new Date(
                this.getView().getModel("CustomerData").getProperty("/BookingDate") || ""
            );
            const reasons = [];

            if (isNaN(bookingDate.getTime())) {
                return reasons;
            }

            const couponStart = new Date(oCoupon.StartDate);
            const couponEnd = new Date(oCoupon.EndDate);

            bookingDate.setHours(0, 0, 0, 0);
            couponStart.setHours(0, 0, 0, 0);
            couponEnd.setHours(0, 0, 0, 0);

            if (
                bookingDate < couponStart ||
                bookingDate > couponEnd
            ) {
                reasons.push("invalidDate");
            }

            return reasons;
        },

        onEditCouponCodeLiveChange: async function () {
            var oCustomerData = this.getView().getModel("CustomerData").getData();
            var edit = this.getView().getModel("edit").getData();

            var sEnteredCode = (edit.CouponCode || sap.ui.getCore().byId("ID_editCouponCode")?.getValue() || "").trim();

            if (!sEnteredCode) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseEnterCouponCode"));
                return;
            }

            try {

                this.getBusyDialog();

                const filter = {
                    CouponCode: sEnteredCode,
                    Status: "Active"
                };

                const oData = await this.ajaxReadWithJQuery(
                    "HM_CouponFacilityCount",
                    filter
                );

                const oCouponData = Array.isArray(oData.data) ? oData.data : [oData.data];

                let oCoupon = oCouponData.find(c =>
                    String(c.CouponCode || "").trim() === sEnteredCode
                );

                if (!oCoupon) {
                    sap.m.MessageToast.show(this.i18nModel.getText("invalidCouponCode"));
                    return;
                }

                // Status validation
                if (String(oCoupon.Status || "").trim() !== "Active") {
                    sap.m.MessageToast.show(this.i18nModel.getText("couponnotActive"));
                    return;
                }

                // Usage validation
                if (
                    Number(oCoupon.couponUsedCount || 0) >=
                    Number(oCoupon.MaxUses || 0)
                ) {
                    sap.m.MessageToast.show(
                        this.i18nModel.getText("couponUsageLimitReached")
                    );
                    return;
                }

                // Facility coupon count validation
                let bCouponLimitReached = false;

                if (oCouponData && oCustomerData.AllSelectedFacilities) {

                    for (let i = 0;
                        i < oCustomerData.AllSelectedFacilities.length;
                        i++) {

                        let item =
                            oCustomerData.AllSelectedFacilities[i];

                        if (!item.CouponCode) {
                            continue;
                        }

                        let existingCoupon =
                            oCouponData.find(c =>
                                c.CouponCode === item.CouponCode
                            );

                        if (!existingCoupon) {
                            continue;
                        }

                        let iUsedCount =
                            oCustomerData.AllSelectedFacilities
                                .filter(f =>
                                    f.CouponCode === item.CouponCode
                                ).length;

                        if (
                            iUsedCount >=
                            Number(existingCoupon.MaxUses || 0)
                        ) {

                            sap.m.MessageToast.show(
                                this.i18nModel.getText(
                                    "couponUsageLimitReached",
                                    [existingCoupon.MaxUses]
                                )
                            );

                            bCouponLimitReached = true;
                            break;
                        }
                    }
                }

                if (bCouponLimitReached) {
                    return;
                }

                // Branch validation
                if (
                    String(oCoupon.BranchCode || "").trim() !==
                    String(oCustomerData.BranchCode || "").trim()
                ) {

                    sap.m.MessageToast.show(
                        this.i18nModel.getText(
                            "thiscouponnotAvailableforthisBranch"
                        )
                    );
                    return;
                }

                // Expiry validation
                if (this._isCouponExpired(oCoupon.EndDate)) {
                    sap.m.MessageToast.show(this.i18nModel.getText("Couponisexpired"));
                    return;
                }

                // Not started validation
                if (this._isCouponNotStarted(oCoupon.StartDate)) {
                    sap.m.MessageToast.show(
                     this.i18nModel.getText("Couponisnotactiveyet")
                    );
                    return;
                }

                // Safe date conversion
                if (edit.StartDate?.includes("/")) {
                    edit.StartDate = edit.StartDate.split("/").reverse().join("-");
                }

                if (edit.EndDate?.includes("/")) {
                    edit.EndDate = edit.EndDate.split("/").reverse().join("-");
                }

                let subtotal = 0;

                if (edit.UnitText === "Per Month") {

                    subtotal = Number(edit.quantity) ? Number(edit.Price) * (edit.TotalUnits || 1) * Number(edit.quantity)
                        : Number(edit.Price) * (edit.TotalUnits || 1);

                } else if (edit.UnitText === "Per Year") {

                    subtotal = Number(edit.quantity) ? Number(edit.Price) * (edit.TotalUnits || 1) *
                        Number(edit.quantity) : Number(edit.Price) * (edit.TotalUnits || 1);

                } else if (edit.UnitText === "Per Day") {

                    subtotal = Number(edit.quantity)
                        ? Number(edit.Price) *
                        (edit.TotalDays || 1) *
                        Number(edit.quantity)
                        : Number(edit.Price) *
                        (edit.TotalDays || 1);

                } else if (edit.UnitText === "Per Hour") {

                    subtotal = Number(edit.quantity)
                        ? Number(edit.Price) *
                        Number(edit.TotalHour || 0) *
                        Number(edit.TotalDays || 0) *
                        Number(edit.quantity)
                        : Number(edit.Price) *
                        Number(edit.TotalHour || 0) *
                        Number(edit.TotalDays || 0);

                } else if (edit.UnitText === "Unit Price") {

                    if (
                        sap.ui.getCore()
                            .byId("id_Period")
                            ?.getSelectedIndex() === 0
                    ) {

                        subtotal = Number(edit.quantity)
                            ? Number(edit.Price) *
                            (edit.TotalDays || 1) *
                            Number(edit.quantity)
                            : Number(edit.Price) *
                            (edit.TotalDays || 1);

                    } else {

                        subtotal = Number(edit.Price || 0);
                    }
                }

                // Minimum value validation
                if (
                    subtotal <
                    Number(oCoupon.MinOrderValue || 0)
                ) {

                    sap.m.MessageToast.show(
                   this.i18nModel.getText("couponBelowMinimum", [oCoupon.MinOrderValue])
                    );

                    return;
                }

                let discountAmount = 0;

                if (
                    String(oCoupon.DiscountType || "")
                        .trim()
                        .toLowerCase() === "percentage"
                ) {

                    discountAmount =
                        subtotal *
                        (Number(oCoupon.DiscountValue || 0) / 100);

                    if (
                        Number(oCoupon.UptoValue || 0) > 0 &&
                        discountAmount >
                        Number(oCoupon.UptoValue || 0)
                    ) {

                        discountAmount =
                            Number(oCoupon.UptoValue || 0);
                    }

                } else {

                    discountAmount =
                        Number(oCoupon.DiscountValue || 0);
                }

                discountAmount =
                    Math.min(discountAmount, subtotal);

                this.getView()
                    .getModel("edit")
                    .setProperty(
                        "/CouponDiscount",
                        discountAmount.toFixed(2)
                    );

                this.getView()
                    .getModel("edit")
                    .setProperty(
                        "/EndDate",
                        edit.EndDate.split("-")
                            .reverse()
                            .join("/")
                    );

            } catch (oError) {

                sap.m.MessageToast.show(
                    "Error applying coupon"
                );

            } finally {

                this.closeBusyDialog();
            }
        },

        oncancelCoupon: function () {
            var oCustomerData = this.getView().getModel("CustomerData").getData();
            oCustomerData.CouponCode = "";

            let rent = Number(oCustomerData.RentPrice || 0);
            let facility = Number(oCustomerData.TotalFacilityPrice || 0);
            let subtotal = rent + facility;
            let cgst;
            let sgst;
            let igst;

            // Completely remove coupon discount
            oCustomerData.Discount = 0;
            oCustomerData.SubTotal = subtotal;

            let grandTotal;

            if (oCustomerData.GSTType === "CGST/SGST") {
                cgst = subtotal * oCustomerData.GSTValue / 100;
                sgst = subtotal * oCustomerData.GSTValue / 100;
                oCustomerData.CGST = cgst;
                oCustomerData.SGST = sgst;
                grandTotal = subtotal + cgst + sgst;

            } else if (oCustomerData.GSTType === "IGST") {
                igst = subtotal * Number(oCustomerData.GSTValue) / 100;

                oCustomerData.IGST = igst;
                grandTotal = subtotal + igst;

            } else {
                grandTotal = subtotal;
            }
            oCustomerData.GrandTotal = grandTotal;
            oCustomerData.DueAmount = oCustomerData.GrandTotal - oCustomerData.PaymentPaid;

            this.getView().getModel("CustomerData").refresh(true);
            this.getView().getModel("VisibleModel").setProperty("/IsCouponApplied", false);
            this.getView().getModel("Bookingmodel").setProperty("/CouponCode", "");

            var oInput = this.getView().byId("couponInput");
            if (oInput) {
                oInput.setValue("");
                oInput.setShowValueHelp(true);
            }
        },

        onUploadDocumentFile: function () {
            if (!this.UD_Dialog) {
                var oView = this.getView();
                this.UD_Dialog = sap.ui.xmlfragment("sap.ui.com.project1.fragment.Upload", this);
                oView.addDependent(this.UD_Dialog);
            }

            sap.ui.getCore().byId("Membername").setSelectedKey("")
            var oCombo = this.getView().byId("idProofType") || sap.ui.getCore().byId("idProofType");
            if (oCombo) {
                oCombo.setSelectedKey("");
                oCombo.setValue("");
            }

            var oFileUploader = this.getView().byId("BT_id_FileUploader") || sap.ui.getCore().byId("BT_id_FileUploader");
            if (oFileUploader) {
                oFileUploader.clear();
            }

            this.UD_Dialog.open();
        },

        onCloseDialog: function () {
            this.UD_Dialog.close();
        },

        onCouponLiveChange: function (oEvent) {
            var oInput = oEvent.getSource();
            var sValue = oInput.getValue();
            // Show icon only if there is value
            oInput.setShowValueHelp(!!sValue);
        },
        oncancelFacilityCoupon: function (oEvent) {

            var oInput = oEvent.getSource();

            oInput.setValue("");
            oInput.setShowValueHelp(false);
            this.getView().getModel("edit").setProperty("/CouponDiscount", "");
        },
        onGSTBooking: function () {

            const CustData = this.getView().getModel("CustomerData").getData();

            if (!this.GST_Dialog) {
                var oView = this.getView();
                this.GST_Dialog = sap.ui.xmlfragment(
                    "sap.ui.com.project1.fragment.GST",
                    this
                );
                oView.addDependent(this.GST_Dialog);
            }

            // Set values
            // sap.ui.getCore().byId("idBranchGSTNumber")
            //     .setValue(CustData.GSTIN || "");

            sap.ui.getCore().byId("idGSTNumber")
                .setValue(CustData.CustomerGSTIN || "").setValueState("None");

            // sap.ui.getCore().byId("idGSTPercentage")
            //     .setValue(CustData.GSTValue || "");



            // sap.ui.getCore().byId("idGSTType")
            //     .setSelectedIndex(
            //         CustData.GSTType === "CGST/SGST" ? 1 : 0
            //     );

            sap.ui.getCore().byId("idCompanyName")
                .setValue(CustData.CustCompanyName || "").setValueState("None");

            sap.ui.getCore().byId("idCompanyAddress")
                .setValue(CustData.CustCompanyAddress || "").setValueState("None");

            // Branch GST visibility
            // var bHasBranchGST = !!(
            //     CustData.GSTIN ||
            //     CustData.GSTValue ||
            //     CustData.GSTType
            // );

            // sap.ui.getCore().byId("idBranchGSTNumber")
            //     .setVisible(!!CustData.GSTIN);

            // sap.ui.getCore().byId("idGSTPercentage")
            //     .setVisible(!!CustData.GSTValue && CustData.GSTValue !== "0");

            // sap.ui.getCore().byId("idGSTType")
            //     .setVisible(!!CustData.GSTType);

            // ALWAYS show customer fields
            sap.ui.getCore().byId("idGSTNumber")
                .setVisible(true);

            sap.ui.getCore().byId("idCompanyName")
                .setVisible(true);

            sap.ui.getCore().byId("idCompanyAddress")
                .setVisible(true);

            this.GST_Dialog.open();
        },
        GST_onCancelButtonPress: function () {
            this.GST_Dialog.close();
        },
        onGSTInputLiveChange: function (oEvent) {
            const oInput = oEvent ?
                oEvent.getSource() :
                sap.ui.getCore().byId(this.getView().createId("idGSTNumber"));

            const sValue = oInput.getValue().trim().toUpperCase();
            oInput.setValue(sValue);

            const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

            // 🔹 If empty or incomplete → no error
            if (!GST_REGEX.test(sValue)) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("gstError"));
                return;
            }
            if (!sValue || sValue.length < 15) {
                oInput.setValueState("None");
                oInput.setValueStateText("");
                return;
            }

            // 🔹 Validate only when length is 15


            // 🔹 Correct GST → ValueState None
            oInput.setValueState("None");
            oInput.setValueStateText("");
        },
        // GST_onsavebuttonpress: function() {
        //      var oView = sap.ui.getCore()

        //     if (
        //         utils.onNumber(oView.byId("idGSTPercentage"), "ID")
        //     ) {
        //         var oCustomerModel = this.getView().getModel("CustomerData")
        //         const CustData = this.getView().getModel("CustomerData").getData();
        //         const oInput = sap.ui.getCore().byId("idGSTNumber").getValue() || "";

        //         var Percentage = sap.ui.getCore().byId("idGSTPercentage").getValue();
        //         var oRadioGroup = sap.ui.getCore().byId("idGSTType");

        //         var iIndex = oRadioGroup.getSelectedIndex();
        //         var sValue = oRadioGroup.getButtons()[iIndex].getText();
        //         const sGSTNumber = oInput.getValue().trim().toUpperCase();

        //         const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
        //         if (!GST_REGEX.test(sGSTNumber)) {
        //             oInput.setValueState("Error");
        //             oInput.setValueStateText(this.i18nModel.getText("gstError"));
        //             return;
        //         }
        //         oCustomerModel.setProperty("/GSTNumber", sGSTNumber);
        //         oCustomerModel.refresh(true);

        //          var SubTotal =CustData.SubTotal
        //                     var CGST = SubTotal * Percentage / 100

        //                           let TotalAmount;

        //                            if(sValue==="IGST"){
        //                             TotalAmount = SubTotal + CGST;
        //                         }else if(sValue==="CGST/SGST"){
        //                             TotalAmount = SubTotal + CGST + CGST;
        //                         }else{
        //                             TotalAmount = SubTotal
        //                         }
        //                         if (CustData.CouponCode || this.Code) {
        //                         var oCouponData = this.getView().getModel("CouponModel").getData();
        //                         var sEnteredCode = this.Code || CustData.CouponCode; // user entered code
        //                         var oMatchedCoupon = oCouponData.find(coupon => coupon.CouponCode === sEnteredCode);


        //                         if (oMatchedCoupon.MinOrderValue <= TotalAmount) {

        //                             if (oMatchedCoupon.DiscountType === "Percentage" && this.CouponDiscount || oMatchedCoupon.DiscountType === "Percentage"
        //                                  && CustData.Discount) {
        //                                 this.CouponDiscount = this.CouponDiscount || oMatchedCoupon.DiscountValue || "0"
        //                                 CustData.Discount = TotalAmount * Number(this.CouponDiscount) / 100
        //                                 if (oMatchedCoupon.UptoValue > 0 && CustData.Discount > oMatchedCoupon.UptoValue) {
        //                                     CustData.Discount = Number(oMatchedCoupon.UptoValue);
        //                                 }
        //                             } else {
        //                                 CustData.Discount = this.CouponDiscount || CustData.Discount || "0.00";
        //                             }

        //                         }
        //                     }




        //                     if(sValue==="IGST"){
        //                     oCustomerModel.setProperty("/IGST", CGST)
        //                      oCustomerModel.setProperty("/GrandTotal", TotalAmount- Number(CustData.Discount) );
        //                     oCustomerModel.setProperty("/DueAmount", TotalAmount - Number(CustData.Discount)- CustData.PaymentPaid);
        //                       oCustomerModel.setProperty("/SGST", 0)
        //                     oCustomerModel.setProperty("/CGST", 0)



        //                     }else{
        //                     oCustomerModel.setProperty("/IGST", 0)

        //                      oCustomerModel.setProperty("/GrandTotal",TotalAmount- Number(CustData.Discount));
        //                     oCustomerModel.setProperty("/DueAmount",TotalAmount- Number(CustData.Discount) - CustData.PaymentPaid);

        //                     }

        //                     oCustomerModel.setProperty("/SubTotal", SubTotal)
        //                       oCustomerModel.setProperty("/GSTValue", Percentage)

        //                     oCustomerModel.setProperty("/Discount", CustData.Discount)
        //         var Payload = {
        //             "GSTType": sValue,
        //             "GSTValue": Percentage,
        //             "CustomerGSTIN": oInput ? oInput.trim().toUpperCase() : CustData.GSTNumber || ""
        //         }

        //         this.getBusyDialog()

        //         this.ajaxUpdateWithJQuery("HM_Booking", {
        //                 data: Payload,
        //                 filters: {
        //                     BookingID: CustData.BookingID
        //                 }
        //             })
        //             .then(async () => {

        //                 // Refresh models
        //                 await this.AD_onSearch();
        //                 sap.m.MessageToast.show(this.i18nModel.getText("GST Details Saved Successfully"));

        //                 this.getView().getModel("VisibleModel").setProperty("/visible", false);
        //                 this.byId("idMonthYearSelect").setVisible(false);
        //             })
        //             .catch(err => {
        //                 sap.m.MessageToast.show(this.i18nModel.getText("errorSavingBooking"));
        //                 console.error(err);
        //             });
        //         this.GST_Dialog.close();
        //     } else {
        //         sap.m.MessageToast.show(this.i18nModel.getText("fillMandatoryFields"));
        //         return;
        //     }
        // },
        GST_onsavebuttonpress: function () {

            const CustData = this.getView()
                .getModel("CustomerData")
                .getData();

            var isMandatoryValid = (

                utils._LCvalidateMandatoryField(
                    sap.ui.getCore().byId("idGSTNumber"),
                    "ID"
                ) &&

                utils._LCvalidateMandatoryField(
                    sap.ui.getCore().byId("idCompanyName"),
                    "ID"
                ) &&

                utils._LCvalidateMandatoryField(
                    sap.ui.getCore().byId("idCompanyAddress"),
                    "ID"
                )

            );

            if (!isMandatoryValid) {
                MessageToast.show(
                    this.i18nModel.getText("mandetoryFields")
                );
                return;
            }
            // var GSTType = this.sSelectedText
            //     ? this.sSelectedText
            //     : (sap.ui.getCore().byId("idGSTType").getSelectedIndex() === 0
            //         ? "IGST"
            //         : "CGST/SGST");
            // var GSTValue = GSTType === "IGST"
            //     ? Number(CustData.orgGSTValue)
            //     : Number(CustData.orgGSTValue) / 2;
             var Ncustomergstin=sap.ui.getCore().byId("idGSTNumber").getValue()
            var smessage
            var GSTStatus

            if(CustData.CustomerGSTIN){
              smessage = `Customer GSTIN updated from ${CustData.CustomerGSTIN} to ${Ncustomergstin}.`;
              GSTStatus="GST Updated"
            }else{
              smessage = `Customer GSTIN added ${Ncustomergstin}.`;
              GSTStatus="GST Added"

            }

            var payload = {
                CustomerGSTIN: sap.ui.getCore().byId("idGSTNumber").getValue(),
                CustCompanyName: sap.ui.getCore().byId("idCompanyName").getValue(),
                CustCompanyAddress: sap.ui.getCore().byId("idCompanyAddress").getValue(),
                BookingID: CustData.BookingID,
                Message:true,
                GSTStatus:GSTStatus,
                Textmessage:smessage,
                LoginName: this.getOwnerComponent().getModel("LoginModel").getData().UserName || "",

                // GSTType: this.sSelectedText,
                // GSTValue: GSTValue,
                // GST: ""
            };

            this.getBusyDialog();

            var oBody = {
                data: payload,
                filters: {
                    BookingID: CustData.BookingID
                }
            };

            this.ajaxUpdateWithJQuery("HM_Booking", oBody).then(async () => {

                await this.AD_onSearch();

                MessageToast.show(
                    this.i18nModel.getText("CustomerGSTDetailsSavedSuccessfully")
                );

                this.GST_Dialog.close();

            }).catch(err => {

                MessageToast.show(
                    this.i18nModel.getText("errorSavingBooking")
                );

            });
        },
        onGSTTypeSelect: function (oEvent) {

            const CustData = this.getView()
                .getModel("CustomerData")
                .getData();
            var oRadioGroup = oEvent.getSource();

            // Selected index (0 or 1)
            var iSelectedIndex = oRadioGroup.getSelectedIndex();

            // Get selected RadioButton text
            this.sSelectedText = oRadioGroup.getButtons()[iSelectedIndex].getText();

            if (this.sSelectedText === "IGST") {
                sap.ui.getCore().byId("idGSTPercentage").setValue(CustData.orgGSTValue)
            } else {
                sap.ui.getCore().byId("idGSTPercentage").setValue(Number(CustData.orgGSTValue) / 2)
            }
        },

        onPercentagetLiveChange: function (oEvent) {
            utils.onNumber(oEvent.getSource(), "ID");
        },

        onchangeCompanyname: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent)
        },
        onchangeConpanyAddress: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent)
        },

        // Signin section

        onSignIn: async function () {

            var oView = this.getView();
            var vm = oView.getModel("LoginViewModel");
            var oCustomerData = oView.getModel("CustomerData").getData();
            var oFragment = this._oLoginAlertDialog;

            const isOTP = true; // since you only use OTP now

            // Fragment controls (IMPORTANT: fragment ID must match load ID)
            const ctrlEmailId = sap.ui.core.Fragment.byId(
                this.createId("LoginAlertDialog"),
                "emailInput"
            );

            const ctrlOTP = sap.ui.core.Fragment.byId(
                this.createId("LoginAlertDialog"),
                "otpInput"
            );

            const sEmail = ctrlEmailId?.getValue()?.trim();
            const sOTP = ctrlOTP?.getValue()?.trim();

            // ================= EMAIL VALIDATION =================
            if (!utils._LCvalidateEmail(ctrlEmailId, "ID")) {
                MessageToast.show(this.i18nModel.getText("mandetoryFields"));
                return;
            } else {
                ctrlEmailId.setValueState("None");
            }

            // ================= OTP VALIDATION =================
            if (!sOTP) {
                ctrlOTP.setValueState("Error");
                ctrlOTP.setValueStateText(this.i18nModel.getText("Entervalid6digitOTP"));
                MessageToast.show(this.i18nModel.getText("Entervalid6digitOTP"));
                return;
            }

            if (!/^\d{6}$/.test(sOTP)) {
                ctrlOTP.setValueState("Error");
                ctrlOTP.setValueStateText(this.i18nModel.getText("Entervalid6digitOTP"));
                MessageToast.show(this.i18nModel.getText("Entervalid6digitOTP"));
                return;
            }

            ctrlOTP.setValueState("None");

            // ================= OPEN BUSY DIALOG =================
            var oBusy = this.getBusyDialog();
            if (oBusy) {
                oBusy.open();
            }

            try {

                // 1️⃣ Verify OTP
                const isValid = await this._verifyOTPWithBackend(sOTP);

                if (!isValid) {
                    MessageToast.show(this.i18nModel.getText("incorrectOTP"));
                    return;
                }

                // 2️⃣ Backend call
                const payload = {
                    CustomerID: oCustomerData.CustomerID,
                    OTP: sOTP
                };

                await this.ajaxReadWithJQuery("HM_Customer", payload);

                // ================= SUCCESS FLOW =================
                var model = oView.getModel("Bookingmodel");
                var data = oCustomerData;

                oView.getModel("VisibleModel").setProperty("/visible", true);

                model.setProperty("/BedTypeName", data.BedType);
                model.setProperty("/CouponCode", data.CouponCode);
                model.setProperty("/UnitText", data.PaymentType);
                model.setProperty("/StartDate", data.StartDate);
                model.setProperty("/EndDate", data.EndDate);
                model.setProperty("/CustomerName", data.CustomerName);
                model.setProperty("/DateOfBirth", data.DateOfBirth);
                model.setProperty("/Gender", data.Gender);
                model.setProperty("/CustomerEmail", data.CustomerEmail);
                model.setProperty("/Country", data.Country);
                model.setProperty("/State", data.State);
                model.setProperty("/City", data.City);
                model.setProperty("/STDCode", data.STDCode);
                model.setProperty("/MobileNo", data.MobileNo);
                model.setProperty("/Salutation", data.Salutation);
                model.setProperty("/Address", data.Address);

                // Payment Type Logic
                if (data.PaymentType === "Per Month") {
                    model.setProperty("/UnitText", "monthly");
                } else if (data.PaymentType === "Per Day") {
                    model.setProperty("/UnitText", "daily");
                } else if (data.PaymentType === "Per Year") {
                    model.setProperty("/UnitText", "yearly");
                }

                if (data.PaymentType !== "Per Day") {
                    this.byId("idMonthYearSelect").setVisible(false);
                }

                if (data.PaymentType === "Per Month" || data.PaymentType === "Per Year") {
                    model.setProperty("/DurationUnit", data.Duration);
                    this.byId("idMonthYearSelect").setVisible(true);
                }

                // ================= RESET =================
                ctrlEmailId?.setValue("");
                ctrlOTP?.setValue("");

                ctrlEmailId?.setValueState("None");
                ctrlOTP?.setValueState("None");

                MessageToast.show("Login Successful");

                if (oFragment) {
                    oFragment.close();
                }

            } catch (err) {
                MessageToast.show(err.message || "Invalid Credentials, Please try again");
            } finally {
                if (oBusy) {
                    oBusy.close();
                }
            }
        },
        onSubmitNewPassword: async function () {
            const oNew = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "newPass");
            const oConf = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "confPass");

            const pass = oNew.getValue().trim();
            const confirm = oConf.getValue().trim();

            // RESET state before validation
            oNew.setValueState("None");
            oConf.setValueState("None");

            // 1) Required check for New Password
            if (!pass) {
                oNew.setValueState("Error");
                oNew.setValueStateText(this.i18nModel.getText("passwordRequired"));
                MessageToast.show(this.i18nModel.getText("passwordRequired"));
                return;
            }

            // 2) Format rule check
            if (!utils._LCvalidatePassword(oNew)) {
                oNew.setValueState("Error");
                oNew.setValueStateText(this.i18nModel.getText("mustContainUppercaseLowercaseNumberSpecialCharacter"));
                return;
            }

            // 3) Required check for Confirm Password
            if (!confirm) {
                oConf.setValueState("Error");
                oConf.setValueStateText(this.i18nModel.getText("confirmPasswordRequired"));
                MessageToast.show(this.i18nModel.getText("confirmPasswordRequired"));
                return;
            }

            // 4) Match both
            if (pass !== confirm) {
                oConf.setValueState("Error");
                oConf.setValueStateText(this.i18nModel.getText("nopasswordmatch"));
                MessageToast.show(this.i18nModel.getText("nopasswordmatch"));
                return;
            }
            //  PASSED ALL VALIDATIONS → SUCCESS STATE
            oConf.setValueState("None");
            // oConf.setValueStateText("Passwords matched");
            this.getBusyDialog()
            try {
                const oFilters = this._oResetUser?.UserID ? {
                    UserID: this._oResetUser.UserID
                } : {
                    EmailID: this._oResetUser?.EmailID
                };
                await this.ajaxUpdateWithJQuery("HM_Login", {
                    data: {
                        Password: btoa(pass)
                    },
                    filters: oFilters
                });
                MessageBox.success("Password Updated Successfully", {
                    title: "Success",
                    onClose: () => {

                        // fully clean values
                        this._clearAllAuthFields?.();
                        this._clearForgotFlow?.();
                        // reset dialog title
                        sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "authDialog")
                            .getCustomHeader()
                            .getContentMiddle()[0]
                            .setText("Sign In");

                        // switch flow back to signin
                        const vm = this.getView().getModel("LoginViewModel");
                        vm.setProperty("/authFlow", "signin");

                        // show login panel
                        vm.setProperty("/authFlow", "signin");
                        vm.setProperty("/forgotStep", 1);
                        vm.setProperty("/dialogTitle", "Sign In");
                    }
                });

            } catch (err) {
                MessageToast.show(this.i18nModel.getText("passwordResetFailed"));
            } finally {
                this.closeBusyDialog() // ALWAYS stop
                this._resetOtpState();
            }
        },

        _startOtpTimer: function () {
            const vm = this.getView().getModel("LoginViewModel");

            this._clearOtpTimer();

            const START = 20;

            vm.setProperty("/canResendOTP", false);
            vm.setProperty("/otpTimer", START);

            // 🔥 UPDATE TEXT IMMEDIATELY (important)
            vm.setProperty("/otpButtonText", `Resend OTP (${START}s)`);

            this._otpInterval = setInterval(() => {

                let remaining = vm.getProperty("/otpTimer");

                remaining--;

                if (remaining <= 0) {
                    this._clearOtpTimer();
                    vm.setProperty("/otpTimer", 0);
                    vm.setProperty("/otpButtonText", "Resend OTP");
                    vm.setProperty("/canResendOTP", true);
                    return;
                }

                vm.setProperty("/otpTimer", remaining);
                vm.setProperty("/otpButtonText", `Resend OTP (${remaining}s)`);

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

            const otpCtrl = sap.ui.getCore().byId("signInOTP");
            otpCtrl?.setValue("");
            otpCtrl?.setEnabled(false);
            otpCtrl?.setValueState("None");
            clearInterval(this._otpInterval);
            this._otpInterval = null;


            vm.setProperty("/canResendOTP", true);
            vm.setProperty("/otpTimer", 0);
            vm.setProperty("/otpButtonText", "Send OTP");
        },

        onValidateUser: async function () {
            const oEmailCtrl = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "fpEmailId");
            const isValid =
                utils._LCvalidateEmail(sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "fpEmailId"), "ID")

            if (!isValid) {
                MessageToast.show(this.i18nModel.getText("fillMandatoryFields"));
                return;
            }

            const sEmail = oEmailCtrl.getValue().trim();

            this.getBusyDialog()

            try {
                const oResp = await this.ajaxCreateWithJQuery("HostelSendOTP", {
                    EmailID: sEmail,
                    Type: "OTP"
                });;

                if (oResp?.success) {
                    MessageToast.show(this.i18nModel.getText("oTPSentCheckyourEmail"));
                    // alert(oResp.OTP);

                    this._oResetUser = {
                        EmailID: sEmail
                    };
                    //  Start resend cooldown
                    this._startOtpCooldown(20);


                    this.getView().getModel("LoginViewModel").setProperty("/forgotStep", 2);
                } else {
                    MessageToast.show(this.i18nModel.getText("noUserFoundwithGivenIDName"));
                }

            } catch (err) {
                const sMsg =
                    err?.responseJSON?.message ||
                    this.i18nModel.getText("forgotOtpSendFailed");
                sap.m.MessageToast.show(sMsg);
            } finally {
                this.closeBusyDialog()
            }
        },

        _verifyOTPWithBackend: async function (otp) {
            var oCustomerData = this.getView().getModel("CustomerData").getData();
            this.getBusyDialog()
            try {
                const oPayload = {
                    CustomerID: oCustomerData.CustomerID,
                    OTP: otp.trim()
                };

                // Call the BaseController Generic Read method
                const oResp = await this.ajaxReadWithJQuery("HM_Customer", oPayload);

                return oResp?.success === true;

            } catch (err) {
                console.error("OTP Verify Error:", err);
                return false;

            } finally {
                this.closeBusyDialog()
            }
        },

        onPressOTP: async function () {

            const oEmailIDCtrl = sap.ui.core.Fragment.byId(
                this.createId("LoginAlertDialog"),
                "emailInput"
            );

            var oCustomerData = this.getView().getModel("CustomerData").getData();
            const sUserId = oEmailIDCtrl?.getValue()?.trim();

            // ================= VALIDATION =================
            if (!utils._LCvalidateEmail(oEmailIDCtrl, "ID")) {
                MessageToast.show(this.i18nModel.getText("MSenterValidEmail"));
                return;
            }

            const payload = {
                CustomerID: oCustomerData.CustomerID,
                CustomerEmail: sUserId,
                Type: "BookingOTP"
            };

            //  Proper BusyDialog

            this.getBusyDialog()
            try {

                const oResp = await this.ajaxCreateWithJQuery("EmailOTP", payload);

                // ================= RESPONSE SAFETY =================
                if (!oResp) {
                    throw new Error("No response from server");
                }

                // ================= SUCCESS =================
                if (oResp.success === true) {

                    MessageToast.show(
                        oResp.message || this.i18nModel.getText("oTPSentCheckyourEmail")
                    );

                    this._oResetUser = {
                        EmailID: sUserId
                    };

                    const oOtpCtrl = sap.ui.core.Fragment.byId(
                        this.createId("LoginAlertDialog"),
                        "otpInput"
                    );

                    if (oOtpCtrl) {
                        oOtpCtrl.setValue("");
                        oOtpCtrl.setValueState("None");
                        oOtpCtrl.setValueStateText("");
                        oOtpCtrl.focus();
                    }

                    this._startOtpTimer?.();

                } else {
                    //  SHOW BACKEND MESSAGE
                    this.closeBusyDialog()
                    MessageToast.show(
                        oResp.message || this.i18nModel.getText("usernotFoundUnabletoSendOTP")
                    );
                }

            } catch (err) {

                this.closeBusyDialog()

                //  SMART ERROR HANDLING
                MessageToast.show(this.i18nModel.getText("invalidCredentialsPleasetryagain"));

                // if (err?.responseJSON?.message) {
                //     errorMsg = err.responseJSON.message;
                // } else if (err?.message) {
                //     errorMsg = err.message;
                // }

                // MessageToast.show(errorMsg);

            } finally {
                this.closeBusyDialog()
            }
        },


        onShowForgotUser: function () {
            this._showForgotSection("secForgotUser");
        },

        _onVerifyOTP: async function () {
            const vm = this.getView().getModel("LoginViewModel");
            const flow = vm.getProperty("/authFlow");

            // Resolve OTP control by flow
            const oOtpInput = (flow === "forgot") ?
                sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "fpOTP") :
                sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signInOTP");

            const otp = oOtpInput.getValue().trim();

            // --- Basic validation ---
            if (!otp) {
                oOtpInput.setValueState(sap.ui.core.ValueState.Error);
                oOtpInput.setValueStateText(this.i18nModel.getText("pleaseEnterOTP"));
                MessageToast.show(this.i18nModel.getText("enterOTP"));
                return;
            }

            if (!/^\d{6}$/.test(otp)) {
                oOtpInput.setValueState(sap.ui.core.ValueState.Error);
                oOtpInput.setValueStateText(this.i18nModel.getText("Entervalid6digitOTP"));
                MessageToast.show(this.i18nModel.getText("invalidOTP"));
                return;
            }

            // Clear any previous error state
            oOtpInput.setValueState(sap.ui.core.ValueState.None);
            oOtpInput.setValueStateText("");

            // --- Backend verification ---
            let isValid = false;

            try {
                isValid = await this._verifyOTPWithBackend(otp);
            } catch (e) {
                MessageToast.show(this.i18nModel.getText("oTPVerificationFailed"));
                return;
            }

            if (!isValid) {
                MessageToast.show(this.i18nModel.getText("incorrectOTP"));
                return;
            }

            //  OTP accepted: reset resend cooldown state
            this._resetOtpCooldown();

            //  Forgot Password Flow

            if (flow === "forgot") {
                vm.setProperty("/forgotStep", 3);
                return;
            }
            try {

                const resp = await this.ajaxReadWithJQuery("HM_Login", {
                    UserID: this._oResetUser?.UserID,
                    UserName: this._oResetUser?.UserName,
                    OTP: otp
                });

                MessageToast.show(this.i18nModel.getText("loginSuccessful"));
                this._setLoggedInUser(resp.data[0]);
                this._resetAllAuthFields();
                this._oSignDialog.close();

            } catch (e) {
                MessageToast.show(this.i18nModel.getText("loginFailed"));
                console.error("OTP login error:", e);

            }
        },
        _startOtpCooldown: function (iSeconds = 20) {
            const vm = this.getView().getModel("LoginViewModel");
            let remaining = iSeconds;

            vm.setProperty("/canResendOTP", false);
            vm.setProperty("/otpButtonText", `Resend OTP in ${remaining}s`);

            if (this._otpInterval) {
                clearInterval(this._otpInterval);
                this._otpInterval = null;
            }

            this._otpInterval = setInterval(() => {
                remaining--;

                if (remaining <= 0) {
                    clearInterval(this._otpInterval);
                    this._otpInterval = null;

                    vm.setProperty("/canResendOTP", true);
                    vm.setProperty("/otpButtonText", "Resend OTP");
                    return;
                }
                vm.setProperty("/otpButtonText", `Resend OTP in ${remaining}s`);

            }, 1000);
        },

        _resetOtpCooldown: function () {
            const vm = this.getView().getModel("LoginViewModel");

            if (this._otpInterval) {
                clearInterval(this._otpInterval);
                this._otpInterval = null;
            }

            vm.setProperty("/otpButtonText", "Send OTP");
            vm.setProperty("/canResendOTP", false);
        },
        _clearAllAuthFields: function () {
            const ids = [
                "signInuserid", "signInusername", "signinPassword",
                "fpEmailId", "fpOTP",
                "newPass", "confPass", "loginOTP"
            ];
            ids.forEach(id => {
                const c = sap.ui.getCore().byId(id);
                if (c) {
                    c.setValue("");
                    c.setValueState("None");
                }
            });
            this._storedLoginCreds = null;
            this._oResetUser = null;
        },

        onBackToLogin: function () {
            // Clean auth data & any internal flags
            this._clearAllAuthFields();

            // Reset only values (not visibility/enabled state)

            sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "fpEmailId").setValue("");

            sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "fpOTP").setValue("");
            sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "newPass").setValue("");
            sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "confPass").setValue("");
            // Update flow using ViewModel
            const vm = this.getView().getModel("LoginViewModel");
            vm.setProperty("/loginMode", "password");
            vm.setProperty("/authFlow", "signin");
            vm.setProperty("/forgotStep", 1);

            vm.setProperty("/authFlow", "signin");
            vm.setProperty("/forgotStep", 1);
            vm.setProperty("/dialogTitle", "Sign In");
            this._resetOtpState();

        },
        onForgotPassword: function () {
            const vm = this.getView().getModel("LoginViewModel");

            vm.setProperty("/authFlow", "forgot");
            vm.setProperty("/forgotStep", 1); // safe, runtime only
            vm.setProperty("/dialogTitle", "Reset Password"); //
        },

        SM_onTogglePasswordVisibility: function (oEvent) {
            const oInput = oEvent.getSource();
            const isPassword = oInput.getType() === "Password";

            oInput.setType(isPassword ? "Text" : "Password");
            oInput.setValueHelpIconSrc(isPassword ? "sap-icon://hide" : "sap-icon://show");
        },

        onUserlivechange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        //onsignup
        // onSignUp: async function () {
        //     const fragId = this.createId("LoginAlertDialog");
        //     const C = (id) => sap.ui.core.Fragment.byId(fragId, id);
        //     var oCustomerData = this.getView().getModel("CustomerData").getData();

        //     const oModel = this.getView().getModel("LoginMode");
        //     const data = oModel.getData();
        //     const std = (C("signUpSTD").getValue() || "").trim();

        //     // ---- VALIDATION GATE ----
        //     const isValid = (
        //         utils._LCstrictValidationSelect(C("signUpSalutation")) &&
        //         utils._LCvalidateName(C("signUpName"), "ID") &&
        //         this.onChangeDOB(C("signUpDOB")) &&
        //         utils._LCstrictValidationSelect(C("signUpGender")) &&
        //         utils._LCvalidateEmail(C("signUpEmail"), "ID") &&
        //         utils._LCvalidateMandatoryField(C("signUpCountry"), "ID") &&
        //         utils._LCvalidateMandatoryField(C("signUpState"), "ID") &&
        //         utils._LCvalidateMandatoryField(C("signUpCity"), "ID") &&
        //         utils._LCvalidateMandatoryField(C("signUpSTD"), "ID") &&
        //         utils._LCvalidateISDmobile(C("signUpPhone"), std) &&
        //         utils._LCvalidateAddress(C("signUpAddress")) &&
        //         utils._LCvalidatePassword(C("signUpPassword")) &&
        //         this.FSM_onConfirm({ getSource: () => C("signUpConfirmPassword") })
        //     );

        //     if (!isValid) {
        //         MessageToast.show(this.i18nModel.getText("MSfillallfields"));
        //         return;
        //     }
        //     // ---- PAYLOAD BUILD ----
        //     // Server timestamp in required format
        //     const TimeDate = new Date().toISOString().replace("T", " ").slice(0, 19);
        //     const payload = {
        //         data: {
        //             Salutation: C("signUpSalutation").getSelectedKey(),
        //             UserName: data.fullname.trim(),
        //             Role: "Customer",
        //             Type: "Customer",
        //             EmailID: data.Email.trim(),
        //             Password: btoa(data.password),
        //             STDCode: data.STDCode || std,
        //             MobileNo: data.Mobileno,
        //             Status: "Active",
        //             TimeDate,
        //             DateOfBirth: data.DateOfBirth || "",
        //             Gender: C("signUpGender").getSelectedKey(),

        //             Country: data.Country,
        //             State: data.State,
        //             City: data.City,
        //             Address: data.Address.trim(),

        //         }
        //     };

        //     this.getBusyDialog()
        //     try {
        //         const oResp = await this.ajaxCreateWithJQuery("HM_Login", payload);

        //         if (!oResp || oResp.success !== true) {
        //             const sFailMsg =
        //                 oResp?.message ||
        //                 this.i18nModel.getText("registrationFailedPleasetryagain");

        //             sap.m.MessageBox.error(sFailMsg, {
        //                 title: "Registration Failed"
        //             });
        //             return;
        //         }
        //         const sUsername = data.fullname.trim();
        //         const Salutation = C("signUpSalutation").getSelectedItem().getText();
        //         const sSuccessMsg = "Thank you " + Salutation + " " + sUsername + ", for registration.\n\n" +
        //             "Your account has been created successfully. You will receive an email shortly with your login credentials.";


        //         MessageBox.success(sSuccessMsg, {
        //             title: "Success",
        //             onClose: () => {

        //                 // Reset login flow
        //                 const vm = this.getView().getModel("LoginViewModel");
        //                 vm.setProperty("/authFlow", "signin");
        //                 vm.setProperty("/loginMode", "password");
        //                 vm.setProperty("/showOTPField", false);
        //                 vm.setProperty("/isOtpEntered", false);
        //                 vm.setProperty("/dialogTitle", "Hostel Access Portal");
        //                 vm.setProperty("/forgotStep", 1);

        //                 // Clear form fields + ui states
        //                 this._resetAllAuthFields?.();
        //                 this._clearAllAuthFields?.();

        //                 // Reset Sign-Up model
        //                 oModel.setData({
        //                     fullname: "",
        //                     Email: "",
        //                     Mobileno: "",
        //                     password: "",
        //                     comfirmpass: "",
        //                     STDCode: "",
        //                     Address: "",
        //                     Country: "",
        //                     State: "",
        //                     City: "",
        //                     Gender: "",
        //                     DateOfBirth: ""
        //                 });

        //                 // Switch UI back to Sign-In
        //                 sap.ui.getCore().byId("signInPanel")?.setVisible(true);
        //                 sap.ui.getCore().byId("signUpPanel")?.setVisible(false);

        //                 // Reset login fields
        //                 sap.ui.getCore().byId("signinPassword")?.setEnabled(true).setValue("");
        //                 sap.ui.getCore().byId("signInOTP")?.setEnabled(false).setValue("");
        //                 sap.ui.getCore().byId("btnSignInSendOTP")?.setVisible(false);
        //                 sap.ui.getCore().byId("signInuserid")?.setValue("");
        //                 sap.ui.getCore().byId("signInusername")?.setValue("");

        //                 this._oSignDialog?.close();

        //                 setTimeout(() => {
        //                     this._oSignDialog?.open();
        //                 }, 200);
        //             }
        //         });

        //     } catch (err) {

        //         let sMsg = "Registration failed! Please try again.";

        //         // ---- Extract backend error message safely ----
        //         if (err?.responseJSON?.message) {
        //             sMsg = err.responseJSON.message;
        //         }
        //         else if (typeof err?.responseText === "string") {
        //             try {
        //                 const oErr = JSON.parse(err.responseText);
        //                 if (oErr?.message) {
        //                     sMsg = oErr.message;
        //                 }
        //             } catch (e) {
        //                 // ignore JSON parse errors
        //             }
        //         }

        //         MessageBox.error(sMsg, {
        //             title: "Registration Failed"
        //         });

        //         console.error("SignUp Error:", err);

        //     } finally {
        //         this.closeBusyDialog()
        //     }
        // },
        onChangeState: function (oEvent) {
            const oState = oEvent.getSource();
            const oModel = this.getView().getModel("LoginMode");

            // sanitize free typing
            oState.setValue(oState.getValue().replace(/[^a-zA-Z\s]/g, ""));

            utils._LCvalidateMandatoryField(oEvent);

            //  ALWAYS WRITE TO MODEL
            const sStateText =
                oState.getSelectedItem()?.getText() ||
                oState.getValue() ||
                "";

            oModel.setProperty("/State", sStateText);

            // reset city whenever state changes
            const oCity = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpCity");
            oModel.setProperty("/City", "");
            oCity.setValue("").setSelectedKey("");

            oCity.getBinding("items")?.filter([
                new Filter("cityName", "EQ", "__NONE__")
            ]);

            // release cities only if country is valid
            const oCountry = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpCountry");
            const sCountryCode =
                oCountry.getSelectedItem()?.getAdditionalText()?.trim();

            if (!sCountryCode || !sStateText) return;

            oCity.getBinding("items")?.filter([
                new Filter("stateName", "EQ", sStateText),
                new Filter("countryCode", "EQ", sCountryCode)
            ]);
        },

        onChangeCity: function (oEvent) {
            const oCity = oEvent.getSource();
            const oModel = this.getView().getModel("LoginMode");

            // sanitize manual typing
            oCity.setValue(oCity.getValue().replace(/[^a-zA-Z\s]/g, ""));

            const oCountry = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpCountry");
            const oState = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpState");

            const hasCountry = !!oCountry.getSelectedItem();
            const hasState = !!oState.getSelectedItem() || !!oState.getValue();

            // parent missing → block
            if (!hasCountry || !hasState) {

                oCity.setValue("");
                oCity.setSelectedKey("");
                oCity.getBinding("items")?.filter([
                    new Filter("cityName", "EQ", "__NONE__")
                ]);

                oCity.setValueState("None");
                return;
            }

            utils._LCvalidateMandatoryField(oEvent);

            //  ALWAYS WRITE TO MODEL
            const sCityText =
                oCity.getSelectedItem()?.getText() ||
                oCity.getValue() ||
                "";

            oModel.setProperty("/City", sCityText);
        },

        FSM_onConfirm: function (oEvent) {
            const oInput = oEvent?.getSource();
            if (!oInput) return false;

            const confirm = (oInput.getValue() || "").trim();
            const pass = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpPassword").getValue().trim();

            // Required
            if (!confirm) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("confirmPasswordRequired"));
                return false;
            }

            // Compare
            if (pass !== confirm) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("nopasswordmatch"));
                return false;
            }

            // Success
            oInput.setValueState("None");
            return true;
        },

        onChangeSalutation: function (oEvent) {
            const oSalutation = oEvent.getSource();
            const sKey = oSalutation.getSelectedKey();
            const oGender = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpGender");

            // Reset gender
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

        onChangeDOB: function (oEventOrControl) {
            const oDP =
                (typeof oEventOrControl.getSource === "function") ?
                    oEventOrControl.getSource() :
                    oEventOrControl;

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

            //  Valid DOB
            oDP.setValueState("None");

            // 🔥 push to model (LoginMode>/DateOfBirth) in yyyy-MM-dd
            const sDob =
                v.getFullYear() + "-" +
                String(v.getMonth() + 1).padStart(2, "0") + "-" +
                String(v.getDate()).padStart(2, "0");

            const oModel = this.getView().getModel("LoginMode");
            oModel.setProperty("/DateOfBirth", sDob);

            return true;
        },

        onCityChange: function (oEvent) {
            const oCity = oEvent.getSource();

            // Sanitize manual typing
            oCity.setValue(oCity.getValue().replace(/[^a-zA-Z\s]/g, ""));

            const oCountry = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpCountry");
            const oState = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpState");

            const hasCountry = !!oCountry.getSelectedItem();
            const hasState = !!oState.getSelectedItem();

            // ❗ User typed a value without valid parents → reset
            if (!hasCountry || !hasState) {
                oCity.setValue("");
                oCity.setSelectedKey("");

                oCity.getBinding("items")?.filter([
                    new Filter("cityName", "EQ", "__NONE__")
                ]);

                oCity.setValueState("None");
                return;
            }

            // Normal mandatory check when parents are valid
            utils._LCvalidateMandatoryField(oEvent);

            // 🔥 PUSH CITY TO MODEL when valid
            const oModel = this.getView().getModel("LoginMode");
            const sCityText = oCity.getSelectedItem()?.getText() || oCity.getValue() || "";
            oModel.setProperty("/City", sCityText);
        },

        onChangeGender: function (oEvent) {
            utils._LCstrictValidationSelect(oEvent.getSource());
        },

        onMobileLivechnage: function (oEvent) {
            const oInput = oEvent.getSource();

            // Digits only
            let val = oInput.getValue().replace(/\D/g, "");
            oInput.setValue(val);

            const stdRaw = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpSTD").getValue() || "";
            const std = stdRaw.replace(/\s+/g, "").startsWith("+") ?
                stdRaw.replace(/\s+/g, "") :
                "+" + stdRaw.replace(/\s+/g, "");

            //  NEW RULE:
            // Don't show error for empty untouched field
            if (val.length === 0) {
                oInput.setValueState("None");
                return;
            }

            // If STD not chosen yet
            if (!std) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("selectISDCodeFirst"));
                return;
            }

            // 🔥 STRICT validation while typing
            const isValid = utils._LCvalidateISDmobile(oInput, std);

            if (!isValid) {
                oInput.setValueState("Error");
                oInput.setValueStateText(this.i18nModel.getText("mobileNoValueState"));
            } else {
                oInput.setValueState("None");
            }
        },

        // onSTDChange: function () {
        //     const oSTD = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpSTD");
        //     const std =this.getView().getModel("Bookingmodel").getProperty("/STDCode");
        //     const oMobile = this.getView().byId("CD_ID_idPhone");

        //     oMobile.setValue("");

        //     // Dynamic maxLength
        //     if (std === "+91") {
        //         oMobile.setMaxLength(10);
        //     } else {
        //         oMobile.setMaxLength(18);
        //     }
        // },

        onAddressChange: function () {
            utils._LCvalidateAddress(sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpAddress"));
        },

        onChangeCountry: function (oEvent) {
            const oCountry = oEvent.getSource();
            oCountry.setValue(oCountry.getValue().replace(/[^a-zA-Z\s]/g, ""));

            utils._LCvalidateMandatoryField(oEvent);

            const oModel = this.getView().getModel("LoginMode");
            const oState = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpState");
            const oCity = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpCity");
            const oSTD = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpSTD");

            // Model reset
            ["State", "City", "Mobileno", "STDCode"].forEach(p =>
                oModel.setProperty("/" + p, "")
            );

            // UI reset
            oState.setValue("").setSelectedKey("");
            oCity.setValue("").setSelectedKey("");
            oSTD.setValue("");

            // Block all child lists until prerequisites
            oState.getBinding("items")?.filter([
                new Filter("stateName", "EQ", "__NONE__")
            ]);
            oCity.getBinding("items")?.filter([
                new Filter("cityName", "EQ", "__NONE__")
            ]);

            const oItem = oCountry.getSelectedItem();
            if (!oItem) return;

            const sCountry = oItem.getText();
            const sCountryCode = oItem.getAdditionalText()?.trim();

            oModel.setProperty("/Country", sCountry);

            // STD handling
            const countries = this.getOwnerComponent()
                .getModel("CountryModel")
                .getData();

            const data = countries.find(c => c.countryName === sCountry);
            if (data?.stdCode) {
                oModel.setProperty("/STDCode", data.stdCode);
                oSTD.setValue(data.stdCode);
                this.onSTDChange();
            }

            // 🚀 RELEASE states only after country valid
            if (sCountryCode) {
                oState.getBinding("items")?.filter([
                    new Filter(
                        "countryCode",
                        FilterOperator.EQ,
                        sCountryCode
                    )
                ]);
            }
        },

        _LCvalidateName: function (oEvent) {
            utils._LCvalidateName(oEvent);
        },

        onSwitchToSignIn: function () {
            const vm = this.getView().getModel("LoginViewModel");
            // -------------------------
            // FLOW RESET
            // -------------------------
            vm.setProperty("/authFlow", "signin");
            vm.setProperty("/loginMode", "password");
            vm.setProperty("/forgotStep", 0);
            vm.setProperty("/dialogTitle", "Sign In");

            // -------------------------
            // RESET OTP + TIMER
            // -------------------------
            this._resetOtpState();

            // -------------------------
            // RESET SIGN-IN FIELDS
            // -------------------------
            ["signInuserid", "signInusername", "signinPassword", "signInOTP"]
                .forEach(id => {
                    const c = sap.ui.getCore().byId(id);
                    if (c) {
                        c.setValue("");
                        c.setValueState("None");
                        c.setValueStateText("");
                    }
                });

            sap.ui.getCore().byId("signinPassword")?.setEnabled(true);
            sap.ui.getCore().byId("signInOTP")?.setEnabled(false);
            sap.ui.getCore().byId("btnSignInSendOTP")?.setVisible(false);

            // -------------------------
            // RESET FORGOT FIELDS
            // -------------------------
            ["fpEmailId", "fpOTP", "newPass", "confPass"]
                .forEach(id => {
                    const c = sap.ui.getCore().byId(id);
                    if (c) {
                        c.setValue("");
                        c.setValueState("None");
                        c.setValueStateText("");
                    }
                });

            // -------------------------
            // 🚫 DISABLE FORGOT FORM
            // -------------------------
            ["fpEmailId", "fpOTP", "newPass", "confPass"]
                .forEach(id => {
                    const c = sap.ui.getCore().byId(id);
                    if (c) c.setEnabled(false);
                });

            // -------------------------
            // PANELS
            // -------------------------
            sap.ui.getCore().byId("signInPanel")?.setVisible(true);
            sap.ui.getCore().byId("signUpPanel")?.setVisible(false);

            // -------------------------
            // HEADER
            // -------------------------
            sap.ui.getCore().byId("authDialog")
                ?.getCustomHeader()
                ?.getContentMiddle()[0]
                ?.setText("Sign In");
        },

        // onSwitchToSignUp: function () {
        //     const vm = this.getView().getModel("LoginViewModel");

        //     const oSignInPanel = sap.ui.getCore().byId("signInPanel");
        //     const oSignUpPanel = sap.ui.getCore().byId("signUpPanel");

        //     oSignInPanel?.setVisible(false);
        //     oSignUpPanel?.setVisible(true);

        //     vm.setProperty("/authFlow", "signup");
        //     vm.setProperty("/dialogTitle", "Hostel Access Portal");
        //     // Set min and max dates for the Date of Birth picker
        //     const oDOBpicker = sap.ui.getCore().byId("signUpDOB");
        //     if (oDOBpicker) {
        //         const oToday = new Date();

        //         // Max date: 10 years ago from today
        //         const oMaxDate = new Date(oToday);
        //         oDOBpicker.setMaxDate(oMaxDate);

        //         // Min date: 100 years ago from today
        //         const oMinDate = new Date(2000, 0, 1);
        //         oDOBpicker.setMinDate(oMinDate);
        //     }
        //     this._resetOtpState();
        //     this._addPasswordGenerateIcon();
        // },

        onEmailliveChange: function (oEvent) {
            utils._LCvalidateEmail(oEvent);
        },
        onSigninPasswordLive: function (oEvent) {
            utils._LCvalidatePassword(oEvent);
        },

        SM_onTogglePasswordVisibility: function (oEvent) {
            const oInput = oEvent.getSource();
            const isPassword = oInput.getType() === "Password";

            oInput.setType(isPassword ? "Text" : "Password");
            oInput.setValueHelpIconSrc(isPassword ? "sap-icon://hide" : "sap-icon://show");
        },
        _getLoginFragmentControl: function (localId) {
            // 1) If you stored the fragment instance (best practice), use it
            if (this._oLoginFragment && typeof this._oLoginFragment.byId === "function") {
                const c = this._oLoginFragment.byId(localId);
                if (c) {
                    console.debug("found via this._oLoginFragment.byId", localId);
                    return c;
                }
            }

            // 2) If you stored dialog instance but not fragment, try to infer prefix from dialog id
            if (this._oLoginAlertDialog && typeof this._oLoginAlertDialog.getId === "function") {
                try {
                    // example dialog id: "__xmlview1--LoginAlertDialog--authDialog"
                    const dialogId = this._oLoginAlertDialog.getId();
                    // get the xmlview prefix (everything before "--LoginAlertDialog--authDialog")
                    const parts = dialogId.split("--");
                    if (parts.length >= 2) {
                        // build prefix: first segment + "--LoginAlertDialog--"
                        const prefix = parts[0] + "--LoginAlertDialog--";
                        const full = prefix + localId; // __xmlview1--LoginAlertDialog--passwordStrengthText
                        const c = sap.ui.getCore().byId(full);
                        if (c) {
                            console.debug("found via dialog prefix", full);
                            return c;
                        }
                    }
                } catch (e) {
                    /* ignore */
                }
            }

            // 3) Try Fragment.byId with raw fragment id (common)
            try {
                const c = sap.ui.core.Fragment.byId("LoginAlertDialog", localId);
                if (c) {
                    console.debug("found via Fragment.byId('LoginAlertDialog',...)", localId);
                    return c;
                }
            } catch (e) {
                /* ignore */
            }

            // 4) Try Fragment.byId with view-scoped id (if you used this.createId when creating fragment)
            try {
                if (this.createId) {
                    const fragId = this.createId("LoginAlertDialog");
                    const c = sap.ui.core.Fragment.byId(fragId, localId);
                    if (c) {
                        console.debug("found via Fragment.byId(this.createId('LoginAlertDialog'),...)", fragId, localId);
                        return c;
                    }
                }
            } catch (e) {
                /* ignore */
            }

            // 5) Try view.byId (if fragment controls were placed inside view aggregation)
            try {
                const c = this.getView().byId(localId);
                if (c) {
                    console.debug("found via view.byId", localId);
                    return c;
                }
            } catch (e) {
                /* ignore */
            }

            // 6) Last resort: global core lookup for any control that endsWith the localId
            const all = sap.ui.getCore().mElements; // internal map, useful for debugging only
            for (const id in all) {
                if (id.endsWith("--" + localId) || id.endsWith("-" + localId) || id === localId) {
                    const c = sap.ui.getCore().byId(id);
                    if (c) {
                        console.debug("found via core fallback", id);
                        return c;
                    }
                }
            }

            console.warn("Could not find login fragment control:", localId);
            return null;
        },

        SM_onChnageSetAndConfirm: function (oEvent) {
            const oInput = oEvent.getSource();
            if (!oInput) {
                return;
            }

            // get the unprefixed id (local id inside fragment)
            const fullId = oInput.getId() || "";
            const localId = fullId.split("--").pop();

            let oStrengthText = null;
            if (localId === "signUpPassword") {
                oStrengthText = this._getLoginFragmentControl("passwordStrengthText");
            } else if (localId === "newPass") {
                oStrengthText = this._getLoginFragmentControl("fpPasswordStrengthText");
            }

            // Pass the actual input control and the strength text (may be null)
            utils._LCvalidatePassword(oInput, oStrengthText);
        },

        SM_onGenerateForgotPassword: function () {
            var oPwdInput = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "newPass");
            var oStrength = sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "fpPasswordStrengthText");

            if (!oPwdInput) {
                console.error("❌ newPass input not found");
                return;
            }

            //  Only generate + validate (NO copying here)
            var pwd = utils._LCgenerateStrongPassword();
            oPwdInput.setValue(pwd);
            utils._LCvalidatePassword(oPwdInput, oStrength);
        },
        onSelectLoginMode: function (e) {
            const vm = this.getView().getModel("LoginViewModel");
            const mode = e.getSource().getText().toLowerCase();

            vm.setProperty("/loginMode", mode);
            vm.setProperty("/showOTPField", false);
            vm.setProperty("/isOtpEntered", false);

            //  guarantee button has text
            if (mode === "otp") {
                vm.setProperty("/otpButtonText", "Send OTP");
            }

            const otpCtrl = sap.ui.core.Fragment.byId(
                this.createId("LoginAlertDialog"),
                "signInOTP"
            );
            if (otpCtrl) {
                otpCtrl.setValue("");
                otpCtrl.setEnabled(false);
            }

            const passCtrl = sap.ui.core.Fragment.byId(
                this.createId("LoginAlertDialog"),
                "signinPassword"
            );
            if (passCtrl) {
                passCtrl.setValue("");
                passCtrl.setValueState("None");
            }
        },

        onDialogClose: function () {

            const oEmail = sap.ui.core.Fragment.byId(
                this.createId("LoginAlertDialog"),
                "emailInput"
            );

            const oOTP = sap.ui.core.Fragment.byId(
                this.createId("LoginAlertDialog"),
                "otpInput"
            );

            //  Clear Email
            if (oEmail) {
                oEmail.setValue("");
                oEmail.setValueState("None");
                oEmail.setValueStateText("");
            }

            //  Clear OTP
            if (oOTP) {
                oOTP.setValue("");
                oOTP.setValueState("None");
                oOTP.setValueStateText("");
            }

            //  Close Dialog
            if (this._oLoginAlertDialog) {
                this._oLoginAlertDialog.close();
            }
        },
        onLoginOtpLive: function (e) {
            const vm = this.getView().getModel("LoginViewModel");
            const input = e.getSource();

            // allow only digits and enforce 6 max
            let val = e.getParameter("value").replace(/\D/g, "");
            if (val.length > 6) val = val.slice(0, 6);

            input.setValue(val);

            const isValid = val.length === 6;
            vm.setProperty("/isOtpEntered", isValid);

            if (val.length === 0) {
                input.setValueState("None");
            } else if (!isValid) {
                input.setValueState("Error");
                input.setValueStateText(this.i18nModel.getText("entervaliddigitOTP"));
            } else {
                input.setValueState("None");
            }
        },
        _addPasswordGenerateIcon: function () {

            const aInputs = [
                sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "signUpPassword"),
                sap.ui.core.Fragment.byId(this.createId("LoginAlertDialog"), "newPass")
            ];

            aInputs.forEach((oInput) => {

                if (!oInput || oInput._hasCopyIcon) return;

                oInput.addEndIcon({
                    src: "sap-icon://copy",
                    tooltip: "Copy password",
                    press: this.SM_onCopyPassword.bind(this)
                });

                oInput._hasCopyIcon = true;
            });
        },

        SM_onCopyPassword: function (oEvent) {
            const oIcon = oEvent.getSource();
            const oInput = oIcon.getParent();

            if (!oInput || !oInput.getValue) return;

            const pwd = oInput.getValue();

            if (!pwd) {
                MessageToast.show(this.i18nModel.getText("noPasswordCopy"));
                return;
            }

            navigator.clipboard.writeText(pwd)
                .then(() => {
                    MessageToast.show(this.i18nModel.getText("passwordCopied"));
                })
                .catch(() => {

                    try {
                        const oTemp = document.createElement("textarea");
                        oTemp.value = pwd;
                        document.body.appendChild(oTemp);
                        oTemp.select();
                        document.execCommand("copy");
                        document.body.removeChild(oTemp);

                        MessageToast.show(this.i18nModel.getText("passwordCopied"));

                    } catch (err) {
                        MessageToast.show(this.i18nModel.getText("copyFailed"));
                    }
                });
        },

        _formatPdfFacilityQuantity: function (sUnitText, iQuantity) {
            const oBundle = this.getView().getModel("i18n").getResourceBundle();
            const mQuantityKeys = {
                "per day": "facilityQtyPerDay",
                "daily": "facilityQtyPerDay",
                "per month": "facilityQtyPerMonth",
                "monthly": "facilityQtyPerMonth",
                "per year": "facilityQtyPerYear",
                "yearly": "facilityQtyPerYear",
                "per hour": "facilityQtyPerHour",
                "hourly": "facilityQtyPerHour"
            };
            const sQuantityKey = mQuantityKeys[String(sUnitText || "").trim().toLowerCase()] || "facilityQtyValue";

            return oBundle.getText(sQuantityKey, [String(iQuantity)]);
        },

        onGeneratePDF: async function (Status) {
            const data = this.getView().getModel("CustomerData").getData();
            var oBookingModel = this.getView().getModel("Bookingmodel").getData();

            const aMembers = data.Documents || [];

            // Primary member first
            const primaryMember = aMembers.find(m => m.IsPrimary);

            const otherMembers = aMembers.filter(m => !m.IsPrimary);
            // Remaining members
            // let filter = { BranchID: [data.BranchCode] };
            // const oCompanyDetailsModel = await this.ajaxReadWithJQuery("HM_Branch", filter);
            const company = this.aBranch[0];
            const checkinTime = company.CheckinTime || "11:00 AM";
            const checkoutTime = company.CheckoutTime || "10:00 PM";

            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({
                orientation: "portrait",
                unit: "mm",
                format: "a4"
            });
            // Convert local image to Base64
            const getBase64Image = (imagePath) => {
                return new Promise((resolve, reject) => {
                    const img = new Image();

                    img.onload = function () {
                        const canvas = document.createElement("canvas");
                        canvas.width = img.width;
                        canvas.height = img.height;

                        const ctx = canvas.getContext("2d");
                        ctx.drawImage(img, 0, 0);

                        resolve(canvas.toDataURL("image/png"));
                    };

                    img.onerror = function () {
                        reject(new Error("Failed to load image: " + imagePath));
                    };
                    img.src = imagePath;
                });
            };

            // Load logo from webapp/images
            const watermarkPath = sap.ui.require.toUrl("sap/ui/com/project1/image/KTL0.png");
            const logoPath = sap.ui.require.toUrl("sap/ui/com/project1/image/KT01Logo.png");

            // Print paths in browser console
            console.log("Watermark Path:", watermarkPath);
            console.log("Logo Path:", logoPath);

            // Load images
            const watermarkImage = await getBase64Image(watermarkPath);
            const LogoImage = await getBase64Image(logoPath);

            const currency = (data.Currency || "INR").trim();
            let currentY = 15;

            // Modern color palette
            const PRIMARY_COLOR = [20, 170, 183];
            const ACCENT_COLOR = [244, 185, 66];
            const LIGHT_GRAY = [245, 245, 245];
            const BORDER_LIGHT = [230, 230, 230];

            const checkNewPage = (requiredSpace = 20) => {
                if (currentY + requiredSpace > 280) {
                    doc.addPage();
                    currentY = 20;
                    return true;
                }
                return false;
            };

            // ========== HEADER SECTION ==========
            doc.setFillColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.rect(0, 0, 210, 35, "F");

            doc.setFillColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.rect(0, 35, 210, 3, "F");

            const circleX = 19;
            const circleY = 20;      // Move the whole circle 1mm down
            const radius = 12;

            const logoSize = 19;

            // White background
            doc.setFillColor(255, 255, 255);
            doc.circle(circleX, circleY, radius, "F");

            // Grey border
            doc.setDrawColor(200, 200, 200);
            doc.setLineWidth(0.8);
            doc.circle(circleX, circleY, radius, "S");

            // Logo
            doc.addImage(
                LogoImage,
                "PNG",
                circleX - (logoSize / 2),
                circleY - (logoSize / 2), // Move logo 1mm down
                logoSize,
                logoSize
            );
            doc.setFont("helvetica", "bold");
            doc.setFontSize(24);
            doc.setTextColor(255, 255, 255);
            doc.text("BOOKING VOUCHER", 36, 22);

            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(255, 255, 255);
            doc.setLineWidth(0.2);
            doc.roundedRect(140, 10, 55, 18, 3, 3, "FD");

            doc.setFontSize(9);
            var Statushow = Status ? Status : data.Status
            doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.text(`Booking ID: ${data.BookingID || "N/A"}`, 142, 17);
            doc.text(`Booked On: ${Formatter.formatDate(data.BookingDate) || "N/A"}`, 142, 22);
            // doc.text(`Status: ${Statushow || "N/A"}`, 142, 28);


            currentY = 45;

            // ========== PROPERTY INFO CARD ==========
            checkNewPage(50);

            // Customer GST details (only shown if customer provided GST info)
            const sCustGSTIN = String(data.CustomerGSTIN || "").trim();
            const sCustCompanyName = String(data.CustCompanyName || "").trim();
            const sCustCompanyAddress = String(data.CustCompanyAddress || "").trim();
            const sPrimaryOccupantName = String(primaryMember ? primaryMember.MemberName : otherMembers[0].MemberName || "").trim();
            const bShowCustomerGST = !!sCustGSTIN;

            const sBranchGSTIN = String(company.GSTIN || "").trim();
            const iLeftWidth = bShowCustomerGST ? 80 : 130;
            const iRightX = 110;

            let address = doc.splitTextToSize(Formatter.formatBranchAddress(company) || "MG Road", iLeftWidth);
            let custAddressLines = bShowCustomerGST
                ? doc.splitTextToSize(`Address: ${sCustCompanyAddress || "-"}`, 80)
                : [];

            // Compute column heights
            let contactY = currentY + 18 + (address.length * 4);
            let iLeftBottomOffset = 18 + (address.length * 4) + (company.GeoLocation ? 15 : 10);
            let iRightBottomOffset = bShowCustomerGST
                ? 33 + (custAddressLines.length * 4)
                : 0;
            let iBoxHeight = Math.max(iLeftBottomOffset, iRightBottomOffset, 45) + 4;

            // Box
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.setLineWidth(0.5);
            doc.roundedRect(15, currentY, 180, iBoxHeight, 5, 5, "FD");

            // Vertical divider when two columns
            if (bShowCustomerGST) {
                doc.setDrawColor(BORDER_LIGHT[0], BORDER_LIGHT[1], BORDER_LIGHT[2]);
                doc.setLineWidth(0.2);
                doc.line(105, currentY + 5, 105, currentY + iBoxHeight - 5);
            }

            // ----- Left column: Branch / Property -----
            doc.setFont("helvetica", "bold");
            doc.setFontSize(16);
            doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.text(company.Name || "PSK Hostel", 20, currentY + 10);

            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.setTextColor(80, 80, 80);
            doc.text(address, 20, currentY + 18);

            doc.setTextColor(100, 100, 100);
            doc.text(`Contact: ${company.Contact || "9122333333"}`, 20, contactY);
            doc.text(`Email: ${company.EmailID || "contact@pskhostel.com"}`, 20, contactY + 5);

            doc.text(
                `GST: ${sBranchGSTIN || "\u2014"}`,
                20,
                contactY + 10
            );

            if (company.GeoLocation) {
                doc.setTextColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
                doc.textWithLink("View Property on Map", 20, contactY + 15, {
                    url: company.GeoLocation
                });
            }

            // ----- Right column: Customer GST details -----
            if (bShowCustomerGST) {
                doc.setFont("helvetica", "bold");
                doc.setFontSize(16);
                doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
                doc.text("Customer Details", iRightX, currentY + 10);

                doc.setFont("helvetica", "normal");
                doc.setFontSize(8.5);
                doc.setTextColor(80, 80, 80);
                doc.text(`Customer Name: ${sPrimaryOccupantName || "-"}`, iRightX, currentY + 18);
                doc.text(`GST: ${sCustGSTIN}`, iRightX, currentY + 23);
                doc.text(`Company Name: ${sCustCompanyName || "-"}`, iRightX, currentY + 28);
                doc.text(custAddressLines, iRightX, currentY + 33);
            }

            currentY += iBoxHeight + 10;

            // ========== GUEST DETAILS ==========
            checkNewPage(40);
            let guestBoxY = currentY;
            const members = data.AllMembers || [];
            let guestBody = [];

            members.forEach((member, index) => {
                guestBody.push([
                    (index + 1).toString(),
                    `${member.Salutation || ""} ${member.Name || "-"}`,
                    member.Gender || "-",
                    Formatter.formatAgeFromDOBOrAge(member.DateOfBirth || member.Age) || "-",
                    member.Relation || "-"
                ]);
            });

            // Title Block
            doc.setFont("helvetica", "bold");
            doc.setFontSize(12);
            doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.text("GUEST DETAILS", 24, guestBoxY + 8);

            // Guest Table Render
            doc.autoTable({
                startY: guestBoxY + 12,
                margin: { left: 20, right: 15 },
                head: [["Sl.No", "Guest Name", "Gender", "Age", "Relation"]],
                body: guestBody,
                theme: "grid",
                styles: {
                    font: "helvetica",
                    fontSize: 8,
                    cellPadding: 3,
                    lineColor: [220, 220, 220],
                    lineWidth: 0.1
                },
                headStyles: {
                    fillColor: PRIMARY_COLOR,
                    textColor: [255, 255, 255],
                    fontStyle: "bold",
                    halign: "center"
                },
                columnStyles: {
                    0: { cellWidth: 15, halign: "center" },
                    1: { cellWidth: 'auto' },
                    2: { cellWidth: 25, halign: "center" },
                    3: { cellWidth: 25, halign: "center" },
                    4: { cellWidth: 30, halign: "center" }
                }
            });

            // Dynamic surrounding frame calculation
            let guestBoxHeight = (doc.lastAutoTable.finalY - guestBoxY) + 6;

            doc.setFillColor(LIGHT_GRAY[0], LIGHT_GRAY[1], LIGHT_GRAY[2]);
            doc.setDrawColor(BORDER_LIGHT[0], BORDER_LIGHT[1], BORDER_LIGHT[2]);
            doc.roundedRect(15, guestBoxY, 180, guestBoxHeight, 4, 4, "S");

            // Colored Side Bar Accent
            doc.setFillColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.rect(15, guestBoxY, 5, guestBoxHeight, "F");

            currentY = doc.lastAutoTable.finalY + 12;

            // ========== STAY DETAILS ==========
            checkNewPage(65);

            const stayCardHeight = 55;
            doc.setFillColor(LIGHT_GRAY[0], LIGHT_GRAY[1], LIGHT_GRAY[2]);
            doc.setDrawColor(BORDER_LIGHT[0], BORDER_LIGHT[1], BORDER_LIGHT[2]);
            doc.roundedRect(15, currentY, 180, stayCardHeight, 4, 4, "FD");

            // Accent Bar matching exact frame height
            doc.setFillColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.rect(15, currentY, 5, stayCardHeight, "F");

            // Title
            doc.setFont("helvetica", "bold");
            doc.setFontSize(12);
            doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.text("STAY DETAILS", 24, currentY + 10);

            // Left Columns
            doc.setFont("helvetica", "bold");
            doc.setFontSize(9);
            doc.setTextColor(90, 90, 90);
            doc.text("Check-in Date", 24, currentY + 22);
            doc.text("Check-out Date", 24, currentY + 34);
            doc.text("Duration", 24, currentY + 46);

            doc.setFont("helvetica", "normal");
            doc.setTextColor(50, 50, 50);
            doc.text(`${oBookingModel.StartDate ? oBookingModel.StartDate : data.StartDate || "-"}`, 60, currentY + 22);
            doc.text(`${oBookingModel.EndDate ? oBookingModel.EndDate : data.EndDate || "-"}`, 60, currentY + 34);
            doc.text(`${data.Duration || "0"} ${data.DurationUnit || ""}`, 60, currentY + 46);

            // Right Columns
            doc.setFont("helvetica", "bold");
            doc.setTextColor(90, 90, 90);
            doc.text("Room Type", 115, currentY + 22);
            doc.text("No Of Guests", 115, currentY + 34);
            doc.text("Booking Status", 115, currentY + 46);

            doc.setFont("helvetica", "normal");
            doc.setTextColor(50, 50, 50);
            doc.text(`${data.BedType || "-"}`, 150, currentY + 22);
            doc.text(`${data.AllMembers.length || "-"}`, 150, currentY + 34);
            doc.text(`${Statushow || "-"}`, 150, currentY + 46);

            // CRITICAL FIX: Establish baseline spacing after the Stay Card
            currentY += stayCardHeight + 12;

            // ========== FACILITY DETAILS TABLE ==========
            const facilities = data.AllSelectedFacilities || [];

            if (facilities.length > 0) {
                if (currentY + 20 > 280) {
                    doc.addPage();
                    currentY = 20;
                }

                // Draw Title
                doc.setFont("helvetica", "bold");
                doc.setFontSize(14);
                doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
                doc.text("FACILITY DETAILS", 15, currentY);

                // Draw Accent Line under title
                doc.setDrawColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
                doc.setLineWidth(0.8);
                doc.line(15, currentY + 3, 70, currentY + 3);

                currentY += 8;

                facilities.sort((a, b) => {
                    if (!a.StartDate || !b.StartDate) {
                        return 0;
                    }

                    const dateA = new Date(a.StartDate.split('/').reverse().join('-'));
                    const dateB = new Date(b.StartDate.split('/').reverse().join('-'));

                    return dateA - dateB;
                });

                let tableBody = facilities.map((item, index) => {

                    let sUnitText = item.UnitText || "-";
                    const bIsExtraBed = [
                        item.FacilityName,
                        item.FacilityChargeType,
                        item.Type
                    ].some(function (sValue) {
                        return String(sValue || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "") === "extrabed";
                    });
                    const bIsQuantityFacility = String(item.SelectionMode || "").trim().toUpperCase() === "QTY";
                    const iQuantity = Math.max(parseInt(item.quantity || item.Quantity, 10) || 1, 1);
                    const bShowQuantityInParticular = bIsExtraBed ||
                        (bIsQuantityFacility && sUnitText !== "Unit Price");
                    const sFacilityQuantity = bShowQuantityInParticular
                        ? `\n${this._formatPdfFacilityQuantity(sUnitText, iQuantity)}`
                        : "";

                    if (item.StartDate && item.EndDate) {
                        const startDate = new Date(item.StartDate.split('/').reverse().join('-'));
                        const endDate = new Date(item.EndDate.split('/').reverse().join('-'));

                        // Difference in days (inclusive)
                        const diffDays = Math.floor((endDate - startDate) / (1000 * 60 * 60 * 24));

                        if (sUnitText === "Unit Price" && bIsQuantityFacility && !bIsExtraBed) {
                            sUnitText = `${sUnitText}\n(${iQuantity} Qty)`;
                        } else if (sUnitText === "Package Price") {
                            if (item.FacilityChargeType === "Entire Booking") {
                                this.qty = `(${iQuantity} Qty / Entire Booking)`
                                sUnitText = `${sUnitText}`;
                            } else {
                                const dailyQty = iQuantity;
                                const totalQty = dailyQty * diffDays;
                                this.qty = `(${dailyQty} Qty / day)`
                                sUnitText = `${sUnitText}\n(${diffDays} days)`;
                            }
                        }
                        else if (sUnitText === "Per Day") {
                            sUnitText = `${sUnitText}\n(${diffDays} Days)`;
                        } else if (sUnitText === "Per Month") {
                            const months =
                                (endDate.getFullYear() - startDate.getFullYear()) * 12 +
                                (endDate.getMonth() - startDate.getMonth());

                            sUnitText = `${sUnitText}\n(${months} Month${months > 1 ? "s" : ""})`;
                        } else if (sUnitText === "Per Year") {
                            const years = endDate.getFullYear() - startDate.getFullYear();

                            sUnitText = `${sUnitText}\n(${years} Year${years > 1 ? "s" : ""})`;
                        }
                        else if (sUnitText === "Per Hour") {

                            sUnitText = `${sUnitText}\n(${item.TotalHour} Hour${Number(item.TotalHour) > 1 ? "s" : ""} x ${diffDays} day${diffDays === 1 ? "" : "s"})`;
                        }
                    }

                    const showQty =
                        item.FacilityChargeType === "Entire Booking" ||
                        item.FacilityChargeType === "DAILY";
                    return [
                        (index + 1).toString(),
                        item.MemberName
                            ? `${item.FacilityName}\n(Member: ${item.MemberName})${showQty ? `\n${this.qty}` : ""}${sFacilityQuantity}`
                            : `${item.FacilityName || "-"}${sFacilityQuantity}`,
                        item.StartDate,
                        item.EndDate,
                        `${Formatter.fromatNumber(
                            item.BasicFacilityPrice
                                ? parseFloat(item.BasicFacilityPrice)
                                : item.Price
                        )} ${data.Currency}`,
                        sUnitText,
                        `${Formatter.fromatNumber(parseFloat(item.TotalAmount) || 0)} ${data.Currency}`
                    ];
                });

                doc.autoTable({
                    startY: currentY,
                    margin: { left: 15, right: 15 },
                    head: [['Sl.No', 'Particular', 'Start Date', 'End Date', 'Gross Price', 'Unit', 'Total']],
                    body: tableBody,
                    theme: 'striped',
                    styles: {
                        font: "helvetica",
                        fontSize: 9,
                        cellPadding: 2,
                        lineColor: [220, 220, 220],
                        lineWidth: 0.1,
                        valign: "middle"
                    },
                    headStyles: {
                        fillColor: PRIMARY_COLOR,
                        textColor: [255, 255, 255],
                        fontStyle: "bold",
                        fontSize: 9,
                        cellPadding: 1.5,
                        halign: "center"
                    },
                    alternateRowStyles: {
                        fillColor: [250, 250, 250]
                    },
                    columnStyles: {
                        0: { cellWidth: 14, halign: "center" },
                        1: { cellWidth: 'auto', halign: "left" },
                        2: { cellWidth: 24, halign: "center" },
                        3: { cellWidth: 24, halign: "center" },
                        4: { cellWidth: 24, halign: "right" },
                        5: { cellWidth: 20, halign: "center" },
                        6: { cellWidth: 24, halign: "right" }
                    }
                });

                currentY = doc.lastAutoTable.finalY + 12;
            }

            // ========== PAYMENT SUMMARY ==========
            const roomRent = parseFloat(data.RentPrice) || 0;
            const facilityTotal = parseFloat(data.TotalFacilityPrice) || 0;
            const subTotal = roomRent + facilityTotal;
            const discount = parseFloat(data.Discount) || 0;
            let grandTotal = subTotal - discount;



            const hasCGST = data.GSTType === "CGST/SGST";
            const hasIGST = data.GSTType === "IGST";

            // Safely estimate dynamic lines based on setup
            let estimatedLines = 6 + (hasCGST ? 2 : hasIGST ? 1 : 0);
            const summaryHeight = (estimatedLines * 6.5) + 15;

            // Dynamic safe page-break execution 
            if (currentY + summaryHeight > 280) {
                doc.addPage();
                currentY = 20;
            }

            const startY = currentY;

            doc.setFont("helvetica", "bold");
            doc.setFontSize(13);
            doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.text("PAYMENT SUMMARY", 20, startY + 10);

            let summaryY = startY + 18;
            const leftX = 20;
            const rightX = 185;

            const addLine = (label, value, isGrandTotal = false) => {
                if (isGrandTotal) {
                    doc.setFont("helvetica", "bold");
                    doc.setFontSize(12);
                    doc.setTextColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
                } else {
                    doc.setFont("helvetica", "normal");
                    doc.setFontSize(10);
                    doc.setTextColor(80, 80, 80);
                }
                doc.text(label, leftX, summaryY);
                doc.text(value, rightX, summaryY, { align: "right" });
                summaryY += 6.5;
            };

            addLine("Room Rent", `${Formatter.fromatNumber(roomRent)} ${data.Currency}`);

            // Render Facility Total row only if there's actual value or entries
            if (facilityTotal > 0 || facilities.length > 0) {
                addLine("Facilities", `${Formatter.fromatNumber(facilityTotal)} ${data.Currency}`);
            }

            if (discount > 0) {
                addLine(
                    `Discount (Coupon: ${data.CouponCode})`,
                    `- ${Formatter.fromatNumber(discount)} ${data.Currency} `
                );
            }

            const finalSubTotal = Number(subTotal) - Number(discount);

            addLine("Sub Total", `${Formatter.fromatNumber(finalSubTotal)} ${data.Currency}`);

            if (hasCGST) {
                const cgst = parseFloat(data.CGST) || 0;
                const sgst = parseFloat(data.SGST) || 0;

                addLine(
                    `CGST (${data.GSTValue}%)`,
                    `${Formatter.fromatNumber(cgst)} ${data.Currency}`
                );

                addLine(
                    `SGST (${data.GSTValue}%)`,
                    `${Formatter.fromatNumber(sgst)} ${data.Currency}`
                );

                grandTotal += cgst + sgst;
            } else if (hasIGST) {
                const igst = parseFloat(data.IGST) || 0;

                addLine(
                    data.GSTLabel === "Tax"
                        ? `Tax Amount (${data.GSTValue}%)`
                        : `IGST (${data.GSTValue}%)`,
                    `${Formatter.fromatNumber(igst)} ${data.Currency}`
                );

                grandTotal += igst;
            }



            summaryY += 1;
            doc.setDrawColor(200, 200, 200);
            doc.setLineWidth(0.3);
            doc.line(leftX, summaryY - 3, rightX, summaryY - 3);

            summaryY += 2;
            addLine("GRAND TOTAL", `${Formatter.fromatNumber(grandTotal)} ${data.Currency}`, true);

            const finalHeight = summaryY - startY + 2;

            // Draw clean background style layout safely
            doc.setDrawColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.setLineWidth(0.3);
            doc.roundedRect(15, startY, 180, finalHeight, 4, 4, "D");

            currentY = startY + finalHeight + 10;

            // ========== AMOUNT IN WORDS ==========
            if (currentY + 25 > 280) {
                doc.addPage();
                currentY = 20;
            }

            doc.setFillColor(LIGHT_GRAY[0], LIGHT_GRAY[1], LIGHT_GRAY[2]);
            doc.setDrawColor(BORDER_LIGHT[0], BORDER_LIGHT[1], BORDER_LIGHT[2]);
            doc.roundedRect(15, currentY, 180, 20, 4, 4, "FD");

            doc.setFont("helvetica", "bold");
            doc.setFontSize(10);
            doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.text("Amount in Words:", 20, currentY + 8);

            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            doc.setTextColor(80, 80, 80);
            const words = await this.convertNumberToWords(grandTotal, currency);
            const wrappedWords = doc.splitTextToSize(words || "Zero Rupees Only", 160);
            doc.text(wrappedWords, 20, currentY + 15);

            currentY += 28;

            // ========== IMPORTANT INFORMATION ==========
            if (currentY + 45 > 280) {
                doc.addPage();
                currentY = 20;
            }

            doc.setFillColor(255, 250, 240);
            doc.setDrawColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.roundedRect(15, currentY, 180, 38, 4, 4, "FD");

            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.setTextColor(PRIMARY_COLOR[0], PRIMARY_COLOR[1], PRIMARY_COLOR[2]);
            doc.text("IMPORTANT INFORMATION", 20, currentY + 8);

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(100, 100, 100);

            const infoItems = [
                "• Valid government ID required at check-in (Passport, Driver's License, etc.)",
                "• GST invoice available at the property upon request",
                `• Check-in: ${checkinTime} | Check-out: ${checkoutTime}`,
                "• Early check-in/late check-out subject to availability"
            ];

            let infoY = currentY + 15;
            infoItems.forEach((item) => {
                doc.text(item, 20, infoY);
                infoY += 5;
            });

            currentY += 45;

            // ========== FOOTER ==========
            if (currentY + 15 > 280) {
                doc.addPage();
                currentY = 20;
            }

            doc.setDrawColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.setLineWidth(0.3);
            doc.line(15, currentY, 195, currentY);

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(120, 120, 120);
            doc.text("Thank you for choosing us! We look forward to hosting you.", 15, currentY + 5);

            doc.setTextColor(ACCENT_COLOR[0], ACCENT_COLOR[1], ACCENT_COLOR[2]);
            doc.text("Premium Hospitality Experience", 195, currentY + 5, { align: "right" });

            // Apply the watermark once after all PDF pages have been created.
            const totalPages = doc.getNumberOfPages();

            for (let i = 1; i <= totalPages; i++) {

                doc.setPage(i);

                const pageWidth = doc.internal.pageSize.getWidth();
                const pageHeight = doc.internal.pageSize.getHeight();

                const imgWidth = 90;
                const imgHeight = 90;

                const x = (pageWidth - imgWidth) / 2;
                const y = (pageHeight - imgHeight) / 2;

                if (doc.saveGraphicsState) {
                    doc.saveGraphicsState();
                }

                if (doc.setGState) {
                    doc.setGState(new doc.GState({ opacity: 0.08 }));
                }

                doc.addImage(
                    watermarkImage,
                    "PNG",
                    x,
                    y,
                    imgWidth,
                    imgHeight,
                    undefined,
                    "FAST"
                );

                if (doc.restoreGraphicsState) {
                    doc.restoreGraphicsState();
                }
            }

            return doc.output("datauristring").split(",")[1];
        },

        onAddNewMemberFromDialog: function () {
            this._mode = "CREATE";
            this._sEditPath = null;

            if (!this.MM_Dialog) {

                var oView = this.getView();

                this.MM_Dialog = sap.ui.xmlfragment(
                    "sap.ui.com.project1.fragment.Memberadd",
                    this
                );

                oView.addDependent(this.MM_Dialog);
            }

            this.getView().getModel("viewModel").setProperty("/mode", "CREATE");

            var sUserID = this.UserID || this.getView().getModel("CustomerData").getData().UserID;

            // Empty Draft
            var oEmptyData = {
                MemberID: "",
                Salutation: "",
                Name: "",
                Gender: "",
                Relation: "",
                DateOfBirth: "",
                STDCode: "",
                MobileNo: "",
                Address: "",
                UserID: sUserID,

                Documents: [{
                    DocumentID: "",
                    DocumentType: "",
                    FileName: "",
                    FileType: "",
                    File: ""
                }]
            };

            this.getView().getModel("BookingView").setProperty("/NewMemberDraft", oEmptyData);

            // Reset controls
            sap.ui.getCore().byId("AD_idSelect").setSelectedKey("").setValueState("None");
            sap.ui.getCore().byId("AD_id_MemberName").setValue("").setValueState("None");
            sap.ui.getCore().byId("AD_id_MemberDOB").setValue("").setValueState("None");
            sap.ui.getCore().byId("AD_id_MemberGenderCombo").setSelectedKey("").setValueState("None");
            sap.ui.getCore().byId("AD_id_MemberRelationCombo").setSelectedKey("").setValueState("None");
            sap.ui.getCore().byId("AD_id_STDCode").setValue("").setSelectedKey("").setValueState("None");
            sap.ui.getCore().byId("AD_id_MobileNo").setValue("").setMaxLength(18).setValueState("None");
            sap.ui.getCore().byId("AD_id_Address").setValue("").setValueState("None");
            sap.ui.getCore().byId("AD_id_DocumentType").setSelectedKey("").setValueState("None");
            sap.ui.getCore().byId("AD_id_FileUploader").setValue("").setValueState("None");

            this.MM_Dialog.open();
        },

        onEditMemberFromDialog: async function (oEvent) {

            if (!this.MM_Dialog) {

                var oView = this.getView();

                this.MM_Dialog = sap.ui.xmlfragment(
                    "sap.ui.com.project1.fragment.Memberadd",
                    this
                );

                oView.addDependent(this.MM_Dialog);
            }

            this._mode = "UPDATE";

            this.getView().getModel("viewModel").setProperty("/mode", "UPDATE");

            var oContext = oEvent.getSource().getBindingContext("BookingView");

            var oData = oContext.getObject();

            // Store selected row path
            this._sEditPath = oContext.getPath();

            // Deep Copy
            var oCopyData = JSON.parse(JSON.stringify(oData));

            this.getBusyDialog();
            try {
                var oDocument = await this._fetchMemberDocument(oCopyData.MemberID);
                oCopyData.Documents = oDocument.DocumentID ? [oDocument] : [];
            } catch (oError) {
                MessageToast.show(oError.message || oError.responseText || "Unable to load member document");
                return;
            } finally {
                this.closeBusyDialog();
            }

            // Ensure Documents array exists
            if (!oCopyData.Documents || !oCopyData.Documents.length) {

                oCopyData.Documents = [{
                    DocumentID:oDocument.DocumentID,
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

            // Contact fields: Self comes from the customer (HM_Login) record.
            if (String(oCopyData.Relation || "").trim().toLowerCase() === "self") {
                var oCustomerInfo = this.getView().getModel("CustomerData").getData() || {};
                oCopyData.STDCode = oCustomerInfo.STDCode || oCopyData.STDCode || "";
                oCopyData.MobileNo = oCustomerInfo.MobileNo || oCopyData.MobileNo || "";
                oCopyData.Address = oCustomerInfo.Address || oCopyData.Address || "";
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
            sap.ui.getCore().byId("AD_id_STDCode").setValue(oCopyData.STDCode || "").setValueState("None");
            sap.ui.getCore().byId("AD_id_MobileNo")
                .setMaxLength(String(oCopyData.STDCode || "").trim() === "+91" ? 10 : 18)
                .setValue(String(oCopyData.MobileNo || "").replace(/\D/g, ""))
                .setValueState("None");
            sap.ui.getCore().byId("AD_id_Address").setValue(oCopyData.Address || "").setValueState("None");

            this.MM_Dialog.open();
        },

        onCloseNewMemberDialog: function () {
            this.MM_Dialog.close();
        },

        onNewMemberDocumentTypeChange: function (oEvent) {

            const oComboBox = oEvent.getSource();

            const sValue = String(oComboBox.getValue() || "").trim();

            if (!sValue) {
                oComboBox.setSelectedKey("");
                oComboBox.setValue("");
                oComboBox.setValueState("None");
                return true;
            }

            const bValid = utils._LCstrictValidationComboBox(oComboBox, "ID");

            if (bValid) {
                const sNewDocType = String(oComboBox.getSelectedKey() || "").trim();

                if (sNewDocType) {
                    this._syncMemberDocumentName(sNewDocType);
                }
            }

            return bValid;
        },

        _syncMemberDocumentName: function (sDocType) {
            const oModel = this.getView().getModel("BookingView");

            if (!oModel) {
                return;
            }

            const sCurrentName = String(
                oModel.getProperty("/NewMemberDraft/Documents/0/FileName") || ""
            ).trim();
            const sNewDocType = sDocType || String(
                oModel.getProperty("/NewMemberDraft/Documents/0/DocumentType") || ""
            ).trim();

            if (!sCurrentName || !sNewDocType || sCurrentName === "Compressing...") {
                return;
            }

            const sExt = sCurrentName.includes(".")
                ? sCurrentName.split(".").pop().toLowerCase()
                : "";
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

        onFileUpload: async function (oEvent) {
            const oModel = this.getView().getModel("BookingView");
            const oUploader = sap.ui.getCore().byId("AD_id_FileUploader");

            const file = oEvent.getParameter("files")?.[0];
            if (!file) return;

            const sDocType = oModel.getProperty("/NewMemberDraft/Documents/0/DocumentType");
            if (!sDocType) {
                sap.m.MessageToast.show(this.i18nModel.getText("pleaseSelectDocumentTypeFirst"));
                if (oUploader) oUploader.clear();
                return;
            }

            const sFileName = file.name || "";
            const sExt = sFileName.includes(".") ? sFileName.split(".").pop().toLowerCase() : "";
            const bAllowedExt = ["jpg", "jpeg", "png", "webp", "pdf"].includes(sExt);
            if (!bAllowedExt) {
                sap.m.MessageToast.show(this.i18nModel.getText("OnlyPDFJPGJPEGPNGWEBPallowed"));
                if (oUploader) oUploader.clear();
                return;
            }

            const sTempId = this._addBusyProcessingRow();
            this._showBusyOnUploader(true);

            let processedFile = file;
            const MAX_SIZE_KB = 400;
            const iMaxSizeBytes = MAX_SIZE_KB * 1024;
            const isImage = ["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type);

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
                        sap.m.MessageToast.show(this.i18nModel.getText("fileCompressionFailed", [file.name]));
                        this._removeProcessingRow(sTempId);
                        return;
                    }
                } else if (file.size > iMaxSizeBytes && !isImage) {
                    sap.m.MessageToast.show(this.i18nModel.getText("fileExceeds400KB", [file.name]));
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

        onRemoveButtonPress: function () {

            const oModel = this.getView().getModel("BookingView");
            oModel.setProperty("/NewMemberDraft/Documents/0/FileName", "");
            oModel.setProperty("/NewMemberDraft/Documents/0/FileType", "");
            oModel.setProperty("/NewMemberDraft/Documents/0/File", "");
            oModel.setProperty("/NewMemberDraft/Documents/0/DocumentType", "");
            oModel.setProperty("/NewMemberDraft/Documents/0/tempId", "");
            oModel.setProperty("/NewMemberDraft/Documents/0/ProcessingActive", false);
            oModel.refresh(true);

            const oFileUploader = sap.ui.getCore().byId("AD_id_FileUploader");

            if (oFileUploader) {
                oFileUploader.clear();
            }
        },

       
onSaveNewMember: async function () {

    var oMember = this.getView().getModel("BookingView")
        .getProperty("/NewMemberDraft");

    var oDocument = oMember.Documents?.[0] || {};
      var oView = sap.ui.getCore();

    // ================= MANDATORY VALIDATION =================

    var bIsValid =
        utils._LCstrictValidationComboBox(oView.byId("AD_idSelect"), "ID") &&
        utils._LCvalidateMandatoryField(oView.byId("AD_id_MemberName"), "ID") &&
        utils._LCvalidateDate(oView.byId("AD_id_MemberDOB"), "ID") &&
        utils._LCstrictValidationComboBox(oView.byId("AD_id_MemberGenderCombo"), "ID") &&
        (
            oMember.Relation === "Self" ||
            utils._LCstrictValidationComboBox(oView.byId("AD_id_MemberRelationCombo"), "ID")
        );

    if (!bIsValid) {
        MessageToast.show(
            this.i18nModel.getText("fillMandatoryFields")
        );
        return;
    }

    // ================= CONTACT VALIDATION =================

    if (!this._validateMemberContactFields()) {
        MessageToast.show(
            this.i18nModel.getText("fillMandatoryFields")
        );
        return;
    }

    var oSTDControl = sap.ui.getCore().byId("AD_id_STDCode");
    var oMobileControl = sap.ui.getCore().byId("AD_id_MobileNo");
    var oAddressControl = sap.ui.getCore().byId("AD_id_Address");

    // ================= DOCUMENT VALIDATION =================

    if (oDocument.DocumentType && !oDocument.File) {
        MessageToast.show(
            this.i18nModel.getText("Pleaseuploadadocument")
        );
        return;
    }

    try {

        this.getBusyDialog();

        // ================= DELETE EMPTY DOCUMENT =================

        if (
            !oDocument.File &&
            oDocument.DocumentID
        ) {
            await this.ajaxDeleteWithJQuery(
                "HM_CustomerDocument",
                {
                    filters: {
                        DocumentID: oDocument.DocumentID
                    }
                }
            );
        }

        // ================= MEMBER ID =================

        if (this._mode === "CREATE") {
            oMember.MemberID = this._generateMemberID();
        }

        // ================= PAYLOAD =================

        var oMemberPayload = {
            MemberID: oMember.MemberID || "",
            Salutation: oMember.Salutation || "",
            Name: oMember.Name || "",
            Relation: oMember.Relation || "",
            Gender: oMember.Gender || "",
            UserID: oMember.UserID || "",
            BookingID: this.getView().getModel("CustomerData").getData()?.BookingID || "",
            LoginName: this.getOwnerComponent().getModel("LoginModel").getData().UserName || "",
            DateOfBirth: oMember.DateOfBirth
                ? oMember.DateOfBirth.split("/").reverse().join("-")
                : "",
            STDCode: String((oSTDControl && (oSTDControl.getSelectedKey() || oSTDControl.getValue())) || "").trim(),
            MobileNo: String((oMobileControl && oMobileControl.getValue()) || "").replace(/\D/g, ""),
            Address: String((oAddressControl && oAddressControl.getValue()) || "").trim()
        };

        if (String(oMemberPayload.Relation || "").trim().toLowerCase() === "self") {
            var oCustomerInfo = this.getView().getModel("CustomerData").getData() || {};
            oMemberPayload.STDCode = oMemberPayload.STDCode || oCustomerInfo.STDCode || "";
            oMemberPayload.MobileNo = oMemberPayload.MobileNo || oCustomerInfo.MobileNo || "";
            oMemberPayload.Address = oMemberPayload.Address || oCustomerInfo.Address || "";
        }

        // Include document only when a file or document type exists
        if (oDocument.File || oDocument.DocumentType) {

            oMemberPayload.Documents = [{
                DocumentID: this._mode === "UPDATE"
                    ? oDocument.DocumentID || ""
                    : "",
                MemberID: oMember.MemberID,
                UserID: oMember.UserID || "",
                DocumentType: oDocument.DocumentType || "",
                FileName: oDocument.FileName || "",
                FileType: oDocument.FileType || "",
                File: oDocument.File || ""
            }];

        } else {
            oMemberPayload.Documents = [];
        }

        var oPayload = {
            Members: [oMemberPayload]
        };

        await this._uploadNewMemberDocument(oPayload);

    } catch (error) {

        console.error("Error saving member:", error);

        MessageToast.show(
            this.i18nModel.getText("Error Uploading Documents")
        );

    } finally {
        this.closeBusyDialog();
    }
},


       
_uploadNewMemberDocument: async function (oDoc) {

    var bIsCreate = this._mode === "CREATE";

    var oModel = this.getView().getModel("BookingView");

    var oDraft = oModel.getProperty("/NewMemberDraft");

    try {

        var aDocuments = oDoc.Members?.[0]?.Documents || [];


            if (bIsCreate) {

                await this.ajaxCreateWithJQuery(
                    "HM_MemberDocument",
                    {
                        data: [oDoc]
                    }
                );

            } else {

                await this.ajaxUpdateWithJQuery(
                    "HM_MemberDocument",
                    {
                        data: [oDoc],
                        filters: {
                            DocumentID: oDraft.Documents?.[0]?.DocumentID
                        }
                    }
                );
            }

        delete this._mMemberDocumentCache[oDraft.MemberID];

        await this._refreshMemberList();

        this.MM_Dialog.close();
     if(bIsCreate){
         MessageToast.show(
            this.i18nModel.getText("memberaddedSuccess")
        );
     }else{
         MessageToast.show(
            this.i18nModel.getText("docUploadSuccess")
        );
     }
        

    } catch (error) {

        console.error("Member document upload error:", error);

        MessageToast.show(
            this.i18nModel.getText("Error Uploading Documents")
        );

        throw error;
    }
},


        _generateMemberID: function () {

            const sUserID = this.getView().getModel("CustomerData").getData().UserID || "";

            // GET MEMBERS ARRAY
            const aMasterMembers =
                this.getView().getModel("BookingView").getProperty("/Members") || [];

            // FILTER CHILD MEMBERS
            const aUserMembers = aMasterMembers.filter(function (oMember) {

                if (!oMember.MemberID) {
                    return false;
                }

                return String(oMember.MemberID)
                    .startsWith(sUserID + "_");
            });

            let iMaxSuffix = 0;

            aUserMembers.forEach(function (oMember) {

                const sMemberID =
                    String(oMember.MemberID || "");

                const aParts =
                    sMemberID.split("_");

                if (aParts.length === 2) {

                    const iSuffix =
                        parseInt(aParts[1], 10);

                    if (
                        !isNaN(iSuffix) &&
                        iSuffix > iMaxSuffix
                    ) {

                        iMaxSuffix = iSuffix;
                    }
                }
            });

            // NEXT NUMBER
            const iNewSuffix =
                iMaxSuffix + 1;

            // FORMAT: 01, 02, 03...
            const sFormattedSuffix =
                String(iNewSuffix)
                    .padStart(2, "0");

            return sUserID + "_" + sFormattedSuffix;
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

        _isSelfMemberDraft: function (oMember) {
            var oSource = oMember || this.getView().getModel("BookingView").getProperty("/NewMemberDraft") || {};
            return String(oSource.Relation || "").trim().toLowerCase() === "self";
        },

        _syncMemberMobileMaxLength: function (sSTDCode) {
            var oMobile = sap.ui.getCore().byId("AD_id_MobileNo");
            if (!oMobile) {
                return 18;
            }
            var iMaxLength = String(sSTDCode || "").trim() === "+91" ? 10 : 18;
            oMobile.setMaxLength(iMaxLength);
            var sMobile = String(oMobile.getValue() || "").replace(/\D/g, "");
            if (sMobile.length > iMaxLength) {
                oMobile.setValue(sMobile.slice(0, iMaxLength));
            }
            return iMaxLength;
        },

        _validateMemberContactFields: function () {
            var oSTD = sap.ui.getCore().byId("AD_id_STDCode");
            var oMobile = sap.ui.getCore().byId("AD_id_MobileNo");
            var oAddress = sap.ui.getCore().byId("AD_id_Address");
            var sSTD = String((oSTD && (oSTD.getSelectedKey() || oSTD.getValue())) || "").trim();
            var sMobile = String((oMobile && oMobile.getValue()) || "").replace(/\D/g, "");
            var bValid = true;

            if (this._isSelfMemberDraft()) {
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
                    var bMobileValid = utils._LCvalidateISDmobile(oMobile, sSTD);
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
            var oSTD = oEvent.getSource();
            var oMobile = sap.ui.getCore().byId("AD_id_MobileNo");
            var sValue = String(oSTD.getSelectedKey() || oSTD.getValue() || "").trim().slice(0, 10);
            var bValidSTD = !sValue || /^\+[1-9][0-9]{0,8}$/.test(sValue);
            if (oSTD.getValue() !== sValue) {
                oSTD.setValue(sValue);
            }
            this.getView().getModel("BookingView").setProperty("/NewMemberDraft/STDCode", sValue);

            if (!sValue) {
                oSTD.setValueState("None");
            } else if (!bValidSTD) {
                oSTD.setValueState("Error");
                oSTD.setValueStateText(this.i18nModel.getText("STDPlusicon"));
            } else {
                oSTD.setValueState("None");
            }

            if (oMobile) {
                var bIndia = sValue === "+91";
                this._syncMemberMobileMaxLength(sValue);
                var sMobile = String(oMobile.getValue() || "").replace(/\D/g, "");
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
            var oInput = oEvent.getSource();
            var oSTD = sap.ui.getCore().byId("AD_id_STDCode");
            var sSTD = String((oSTD && (oSTD.getSelectedKey() || oSTD.getValue())) || "").trim();
            var sValue = String(oInput.getValue() || "").replace(/\D/g, "");
            var iMaxLength = sSTD === "+91" ? 10 : 18;
            oInput.setMaxLength(iMaxLength);
            if (sValue.length > iMaxLength) {
                sValue = sValue.slice(0, iMaxLength);
            }
            oInput.setValue(sValue);
            this.getView().getModel("BookingView").setProperty("/NewMemberDraft/MobileNo", sValue);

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
            var bValid = utils._LCvalidateISDmobile(oInput, sSTD);
            oInput.setValueStateText(this.i18nModel.getText(
                sSTD === "+91" ? "MSmobileNoValueStateIN" : "MSmobileNoValueStateINT"
            ));
            if (!bValid) {
                oInput.setValueState("Error");
            }
        },

        onMemberAddressChange: function (oEvent) {
            var oInput = oEvent.getSource();
            this.getView().getModel("BookingView").setProperty("/NewMemberDraft/Address", oInput.getValue() || "");
            oInput.setValueState("None");
        },

        MS_viewimagetable: async function (oEvent) {
            this.tableview = true
            await this.MS_viewimage(oEvent)
        },
        MS_viewimagefragment: function (oEvent) {
            this.tableview = false
            this.MS_viewimage(oEvent)
        },

        MS_viewimage: async function (oEvent) {
            let oDraft;
            if (this.tableview === true) {
                oDraft = oEvent.getSource()
                    .getBindingContext("BookingView")
                    ?.getObject();

                if (!oDraft?.MemberID) {
                    MessageToast.show(this.i18nModel.getText("Nodocumentavailable"));
                    return;
                }

                this.getBusyDialog();
                try {
                    const oDocument = await this._fetchMemberDocument(oDraft.MemberID);
                    if (!oDocument.File) {
                        MessageToast.show(this.i18nModel.getText("Nodocumentavailable"));
                        return;
                    }
                    this._previewDocument(oDocument);
                } catch (oError) {
                    MessageToast.show(oError.message || oError.responseText || "Unable to load member document");
                } finally {
                    this.closeBusyDialog();
                }
                return;
            } else {
                oDraft = this.getView().getModel("BookingView").getProperty("/NewMemberDraft")
            }

            const oDocument = oDraft?.Documents?.[0];

            if (!oDocument?.File) {
                sap.m.MessageToast.show(this.i18nModel.getText("Nodocumentavailable"));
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
            if (!(oFileBuffer && oFileBuffer.type === "Buffer" && Array.isArray(oFileBuffer.data))) {
                return oFileBuffer || "";
            }

            var sBinary = "";
            for (var i = 0; i < oFileBuffer.data.length; i += 0x8000) {
                sBinary += String.fromCharCode.apply(null, oFileBuffer.data.slice(i, i + 0x8000));
            }
            return btoa(sBinary);
        },

        _fetchMemberDocument: async function (sMemberID) {
            var sCacheKey = String(sMemberID || "").trim();
            if (!sCacheKey) {
                return {};
            }

            // if (Object.prototype.hasOwnProperty.call(this._mMemberDocumentCache, sCacheKey)) {
            //     return this._mMemberDocumentCache[sCacheKey];
            // }

            var oResponse = await this.ajaxReadWithJQuery("HM_Documentonly", {
                MemberID: sCacheKey
            });
            var aDocuments = Array.isArray(oResponse) ? oResponse :
                (Array.isArray(oResponse?.HM_Documentonly) ? oResponse.HM_Documentonly :
                    (Array.isArray(oResponse?.Documents) ? oResponse.Documents :
                        (Array.isArray(oResponse?.data) ? oResponse.data : (oResponse?.data ? [oResponse.data] : []))));
                        if(aDocuments)

var aDocs = 
     aDocuments.filter(item =>
        item.DocumentType?.includes("Aadhaar Card") ||
        item.DocumentType?.includes("Driving License") ||
        item.DocumentType?.includes("Pan Card") ||
        item.DocumentType?.includes("Passport")        
    )
            var oDocument = aDocs[0];

            if (!oDocument) {
                this._mMemberDocumentCache[sCacheKey] = {};
                return {};
            }

            var oNormalized = Object.assign({}, oDocument, {
                File: this._bufferToBase64(oDocument.File),
                MemberID: oDocument.MemberID || sCacheKey
            });
            this._mMemberDocumentCache[sCacheKey] = oNormalized;
            return oNormalized;
        },

        _isSelfMemberRecord: function (oMember) {
            return String((oMember && oMember.Relation) || "").trim().toLowerCase() === "self";
        },

        /**
         * HM_Memberonly does not return STDCode/MobileNo/Address for the Self
         * member, so re-apply them from the customer booking record.
         */
        _mergeSelfContactFields: function (aMembers) {
            var oCustomerData = this.getView().getModel("CustomerData").getData() || {};
            return (aMembers || []).map(function (oMember) {
                if (!this._isSelfMemberRecord(oMember)) {
                    return oMember;
                }
                return Object.assign({}, oMember, {
                    STDCode: oCustomerData.STDCode || oMember.STDCode || "",
                    MobileNo: oCustomerData.MobileNo || oMember.MobileNo || "",
                    Address: oCustomerData.Address || oMember.Address || ""
                });
            }.bind(this));
        },

        _refreshMemberList: async function () {
            var sUserID = this.UserID || this.getView().getModel("CustomerData").getProperty("/UserID");
            var oResponse = await this.ajaxReadWithJQuery("HM_Memberonly", { UserID: sUserID });
            var aMembers = Array.isArray(oResponse?.data) ? oResponse.data : (oResponse?.data ? [oResponse.data] : []);
            aMembers = this._mergeSelfContactFields(aMembers);
            var oMemberModel = this.getView().getModel("BookingView");

            if (!oMemberModel) {
                oMemberModel = new JSONModel({});
                this.getView().setModel(oMemberModel, "BookingView");
            }
            oMemberModel.setProperty("/Members", aMembers);
            oMemberModel.refresh(true);
            return aMembers;
        },

        _previewDocument: async function (oDoc) {

            const sRawSource = String(
                oDoc?.File ||
                oDoc?.Document ||
                oDoc?.Attachment ||
                ""
            ).trim();

            if (!sRawSource) {

                sap.m.MessageToast.show(
                    this.i18nModel.getText("Nodocumenttopreview")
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

                let current = String(sValue)
                    .replace(/\s/g, "");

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

                    try {

                        const decoded = atob(current);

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

                        current = decoded.replace(/\s/g, "");

                    } catch (e) {

                        console.error("Decode failed:", e);

                        break;
                    }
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

                    MessageToast.show(this.i18nModel.getText("fileDownloaded"));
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
               this.i18nModel.getText("Unsupporteddocumentformat")
            );
        },
        onUploadDocumentFile: async function () {

            if (!this.UD_Dialog) {
                var oView = this.getView();

                this.UD_Dialog = sap.ui.xmlfragment(
                    "sap.ui.com.project1.fragment.Membertable",
                    this
                );

                oView.addDependent(this.UD_Dialog);
            }

            var sPropertyType = this.getView()
                .getModel("CustomerData")
                .getProperty("/PropertyType");

            var oTable = sap.ui.getCore().byId("abmemberSelectTable");

            // if (sPropertyType === "Hostel") {
            //     oTable.setMode("SingleSelectLeft");
            // } else {
            //     oTable.setMode("MultiSelect");
            // }

            oTable.removeSelections(true);

            var oCustomerModel = this.getView().getModel("CustomerData");
            var oCustomerData = oCustomerModel.getData();

            var userID = oCustomerData.UserID;

            // Get selected MemberIDs from Documents
            var aDocs = oCustomerModel.getProperty("/Documents") || [];

            var aSelectedMemberIds = aDocs.map(function (doc) {
                return doc.MemberID;
            });

            const filter = {
                UserID: userID
            };

            this.getBusyDialog();

            try {

                var item = await this.ajaxReadWithJQuery("HM_Memberonly", filter);

                var aMember = Array.isArray(item.data) ? item.data : [item.data];

                // HM_Memberonly omits contact fields for the Self member; restore
                // them from the customer record so the table/dialogs show them.
                aMember = this._mergeSelfContactFields(aMember);

                // Show ALL members
                var oMemberModel = new sap.ui.model.json.JSONModel({
                    Members: aMember
                });

                this.getView().setModel(oMemberModel, "BookingView");

                // Wait for binding and pre-select only members in Documents
                setTimeout(function () {

                    oTable.getItems().forEach(function (oItem) {

                        var oMember = oItem.getBindingContext("BookingView").getObject();

                        if (aSelectedMemberIds.includes(oMember.MemberID)) {
                            oTable.setSelectedItem(oItem, true);
                        }

                    });

                }, 200);

                this.UD_Dialog.open();

            } catch (e) {
                sap.m.MessageBox.error("Failed to load members");
            } finally {
                this.closeBusyDialog();
            }
        },
     onMemberSelectionChange: function (oEvent) {

    var oTable = oEvent.getSource();

    var aDocuments = this.getView()
        .getModel("CustomerData")
        .getData() || {};

    var facilities = Number(
        (aDocuments.AllSelectedFacilities || [])
            .filter(item => item.FacilityChargeType === "Extra Bed")
            .at(-1)?.quantity || 0
    );

    var Extrabed = facilities > 0 ? facilities : 0;

    var iCustomerCount;

    if (
        aDocuments.PropertyType === "Hostel" ||
        aDocuments.PropertyType === "PG"
    ) {
        iCustomerCount = 1 + Extrabed;
    } else {
        iCustomerCount =
            Number(aDocuments.NoOfPersons || 0) + Extrabed;
    }

    var iSelectedCount = oTable.getSelectedItems().length;

    // Check maximum selection
    if (iSelectedCount > iCustomerCount) {

        var oItem = oEvent.getParameter("listItem");
        var bSelectAll = oEvent.getParameter("selectAll");

        if (bSelectAll || !oItem) {

            // Header Select All: retain only maximum allowed members
            var aSelectedItems = oTable.getSelectedItems();

            for (var i = iCustomerCount; i < aSelectedItems.length; i++) {
                oTable.setSelectedItem(aSelectedItems[i], false);
            }

        } else {

            // Individual selection: unselect latest member
            oTable.setSelectedItem(oItem, false);
        }

        sap.m.MessageToast.show(
            this.i18nModel.getText(
                "maxMembersSelection",
                [iCustomerCount]
            )
        );
    }
},
        onCloseMemberSelectionDialog: function () {
            this.UD_Dialog.close();
        },
        onMemberSearch: function (oEvent) {
            const sValue = String(oEvent.getParameter("newValue") || oEvent.getParameter("query") || "").trim();
            const oTable = sap.ui.getCore().byId("abmemberSelectTable");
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
                        new Filter("Address", FilterOperator.Contains, sValue)
                    ],
                    and: false
                })];
            }

            oBinding.filter(aFilters);
        },

      

        onConfirmMemberSelection: async function () {

            var oTable = sap.ui.getCore().byId("abmemberSelectTable");

            if (!oTable) {
                sap.m.MessageToast.show("Member selection table not found");
                return;
            }

            // Get selected members before starting asynchronous calls
            var aSelectedItems = oTable.getSelectedItems();

            if (!aSelectedItems || aSelectedItems.length === 0) {
                sap.m.MessageToast.show(
                    this.i18nModel.getText("Pleaseselectatleastonemember")
                );
                return;
            }

            // Store member objects, not table row references
            var aSelectedMembers = aSelectedItems.map(function (oItem) {

                var oContext = oItem.getBindingContext("BookingView");

                return oContext ? oContext.getObject() : null;

            }).filter(Boolean);

            if (aSelectedMembers.length === 0) {
                sap.m.MessageToast.show("Unable to get selected members");
                return;
            }

            var oModel = this.getView().getModel("CustomerData");
            var oData = oModel.getData();

            var aDocs = [];

            const primaryMemberID = (oData.MemberID || "")
                .split(",")[0]
                .trim();

            this.getBusyDialog();

            try {

                // Fetch documents for all selected members
                var aDocumentResults = await Promise.all(

                    aSelectedMembers.map(async (oMember) => {

                        var doc = await this._fetchMemberDocument(
                            oMember.MemberID
                        );

                        var bSelfMember = String(oMember.Relation || "").trim().toLowerCase() === "self";
                        var oCustomerInfo = oData || {};
                        var oMemberDocument = {
                            MemberID: oMember.MemberID,
                            MemberName: oMember.Name,
                            Salutation: oMember.Salutation,
                            Relation: oMember.Relation,
                            Gender: oMember.Gender,
                            DateOfBirth: Formatter.formatAgeFromDOBOrAge(
                                oMember.DateOfBirth
                            ),
                            STDCode: bSelfMember ? (oCustomerInfo.STDCode || oMember.STDCode || "") : (oMember.STDCode || ""),
                            MobileNo: bSelfMember ? (oCustomerInfo.MobileNo || oMember.MobileNo || "") : (oMember.MobileNo || ""),
                            Address: bSelfMember ? (oCustomerInfo.Address || oMember.Address || "") : (oMember.Address || ""),
                            IsPrimary: oMember.MemberID === primaryMemberID
                        };

                        if (doc && doc.DocumentID) {

                            Object.assign(oMemberDocument, {
                                DocumentID: doc.DocumentID,
                                DocumentType: doc.DocumentType,
                                FileName: doc.FileName,
                                FileType: doc.FileType,
                                File: doc.File
                            });

                        }

                        return oMemberDocument;

                    })

                );

                aDocs = aDocumentResults;

            } catch (oError) {

                MessageToast.show(
                    oError.message ||
                    oError.responseText ||
                    "Unable to load member documents"
                );

                return;

            } finally {

                this.closeBusyDialog();

            }

            // Store current documents
            oModel.setProperty("/Documents", aDocs);

            // Get previously selected members
            var aOldMembers = oModel.getProperty("/AllMembers") || [];

            // Get currently selected members
            var aCurrentMembers = aDocs
                .filter(doc => doc.MemberID && doc.MemberName)
                .map(doc => ({
                    MemberID: doc.MemberID,
                    Name: doc.MemberName,
                    Gender: doc.Gender,
                    DateOfBirth: doc.DateOfBirth,
                    Relation: doc.Relation,
                    Salutation: doc.Salutation,
                    STDCode: doc.STDCode || "",
                    MobileNo: doc.MobileNo || "",
                    Address: doc.Address || ""
                }));

            // Find removed members
            var aPreviousMembers = aOldMembers.filter(oldMember =>
                !aCurrentMembers.some(currentMember =>
                    currentMember.MemberID === oldMember.MemberID
                )
            );

            // Find newly added members
            var aAddedMembers = aCurrentMembers.filter(currentMember =>
                !aOldMembers.some(oldMember =>
                    oldMember.MemberID === currentMember.MemberID
                )
            );

            // Check whether member selection changed
            var bMembersChanged =
                aPreviousMembers.length > 0 ||
                aAddedMembers.length > 0;

            if (bMembersChanged && aOldMembers.length > 0) {

                var sOldNames = aOldMembers
                    .map(member => member.Name)
                    .join(", ");

                var sNewNames = aCurrentMembers
                    .map(member => member.Name)
                    .join(", ");

                this.sMessage = "Booking details modified and Members " + sOldNames +
                    " has been changed to " +
                    (sNewNames || "No members");

            }

            // Store removed members
            oModel.setProperty("/PreviousMembers", aPreviousMembers);

            // Update current members
            oModel.setProperty("/AllMembers", aCurrentMembers);

            // Close dialog
            if (this.UD_Dialog) {
                this.UD_Dialog.close();
            }

            // Show success message
            sap.m.MessageToast.show(
                this.i18nModel.getText("Selectedmemberaddedsuccessfully")
            );

        },

        onGenerateInvoice: function (oEvent) {
            var CustomerData = this.getView().getModel("CustomerData").getData();


            if (CustomerData.PaymentType === "Per Day") {
                this.getOwnerComponent().getRouter().navTo("RouteManageInvoiceDetails", {
                    sPath: "X" + "," + encodeURIComponent(this.getView().getModel("CustomerData").getProperty("/BookingID")),
                    dash: "ManageInvoice"
                });
            } else {
                var oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteManageInvoice", {
                    sPath: "BookingPage"
                });
            }
        },
        onPressDeposit: function () {
           var BookingID= this.getView().getModel("CustomerData").getProperty("/BookingID")
           var sBookingID= btoa(BookingID.toString())
            var oRouter = this.getOwnerComponent().getRouter()
            oRouter.navTo("RouteDeposit", {
                from: "ManageBoooking",
                BookingID:encodeURIComponent(sBookingID)
            });
        }
    });
});
