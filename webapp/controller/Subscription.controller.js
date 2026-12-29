sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/BusyIndicator",
    "sap/ui/core/Fragment",
    "../utils/validation",
    "../model/formatter",

], function (BaseController, JSONModel, MessageToast, MessageBox, BusyIndicator, Fragment, utils,Formatter) {
    "use strict";

    function getPackagePriority(vPriority) {
        if (vPriority === null || vPriority === undefined || String(vPriority).trim() === "") {
            return null;
        }

        var iPriority = Number(vPriority);
        return isFinite(iPriority) ? iPriority : null;
    }

    return BaseController.extend("sap.ui.com.project1.controller.Subscription", {
        Formatter: Formatter,

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteSubscription").attachMatched(this._onRouteMatched, this);
        },

        onSubscriptionInvoice: function () {
            this.getOwnerComponent().setModel(new JSONModel({
                sPath: this.sPath,
                from: this.from
            }), "SubscriptionInvoiceReturnModel");
            this.getRouter().navTo("RouteSubscriptionInvoice");
        },

        /* ROUTE MATCHED */
        _onRouteMatched: async function (oEvent) {
            this._showBusy();
            try {
                await this.commonLoginFunction("Booking");
                this.LoginModel = this.getView().getModel("LoginModel");

                this.sPath = oEvent.getParameter("arguments").sPath;
                this.from = oEvent.getParameter("arguments").from;


                // LEAVING THE "BROWSE PACKAGES" CONTEXT ENTIRELY -> CLEAR ANY STALE UPGRADE FLAG
                if (this.sPath === "ApplySunscription") {
                    this._oSubscriptionToUpgrade = null;
                }

                // FLAG THE VIEW MODE FOR XML VISIBILITY BINDING
                this.getView().setModel(new JSONModel({
                    IsViewSubscription: this.sPath === "ViewSubscrption",
                    IsApplySubscription: this.sPath !== "ViewSubscrption",
                    IsUpgradeMode: this.sPath !== "ViewSubscrption" && !!this._oSubscriptionToUpgrade
                }), "PageModeModel");

                this.getView().setModel(new JSONModel({
                    items: [], count: 0, selectedTiers: { Basic: false, Silver: false, Gold: false, Platinum: false }
                }), "compareModel");

                // ALWAYS SET upgradeModel (EVEN EMPTY) SO XML BINDINGS DON'T BREAK
                this.getView().setModel(new JSONModel({
                    SubscriptionID: null,
                    OldPackageID: null,
                    OldPackageName: "",
                    OldPackagePriority: null,
                    OldEndDate: "",
                    OldAmount: 0,
                    RemainingDays: 0,
                    UnusedValue: 0
                }), "upgradeModel");

                        let filter = { companyCode: "KT001" };

             const oCompanyDetailsModel = await this.ajaxReadWithJQuery("CompanyCodeDetails", filter);
             this.getView().setModel(new JSONModel(oCompanyDetailsModel?.data || []), "CompanyDetailsModel");

                if (this.sPath === "ViewSubscrption") {
                    await this._getCustomerSubscriptions();
                } else {
                    await this._getPackages();
                    if (this._oSubscriptionToUpgrade) {
                        this._buildUpgradeContext();
                    }

                    
                           const oPackageModel = this.getView().getModel("packageModel");

const iGSTPercentage = Number(
    this.getView().getModel("CompanyDetailsModel").getData()[0].GSTPercentage 
) || 18;

const gstin =this.getView().getModel("CompanyDetailsModel").getData()[0].gstin


const sGSTIN = this.getView()
    .getModel("LoginModel")
    .getProperty("/GSTIN") || "";

const aPackages = oPackageModel.getData() || [];

aPackages.forEach(function (oPackage) {

    oPackage.GSTPercentage = iGSTPercentage;

    if (sGSTIN?.substring(0, 2) === "29") {
        oPackage.GSTType = "CGST/SGST";
        
    }else if(gstin.substring(0, 2) === "29" && (sGSTIN.substring(0, 2) === "29" || sGSTIN==="")){
        oPackage.GSTType = "CGST/SGST";
    }else {
        oPackage.GSTType = "IGST";
    }
});


oPackageModel.setData(aPackages);
oPackageModel.refresh(true);
                }
   

            } catch (e) {
                this._hideBusy();
                MessageToast.show("Initialization failed");
            }
        },

        /* FETCH CUSTOMER'S OWN SUBSCRIPTIONS AND ENRICH WITH PACKAGE + STATUS INFO */
       
_getCustomerSubscriptions: async function () {
    try {
        let filter;

        if (this.LoginModel.getProperty("/Role") === "Admin") {
            filter = {
                UserID: this.LoginModel.getProperty("/UserID")
            };
        } else {
            filter = {
                UserID: this.LoginModel.getProperty("/Type")
            };
        }

        const oData = await this.ajaxReadWithJQuery("Subscription", filter);
        let aData = oData?.data || [];
        let PData = oData?.data || [];


        let oToday = new Date();
        oToday.setHours(0, 0, 0, 0);

        // FETCH ALL PACKAGES ONCE
        const oPackageData = await this.ajaxReadWithJQuery("Package");
        let aPackages = oPackageData?.data || [];

        let oPackageMap = {};

        aPackages.forEach(function (p) {
            oPackageMap[p.PackageID] = p;
        });

        aData.forEach(function (oSub) {

            let oPkg = oPackageMap[oSub.PackageID] || {};

            oSub.PackageDisplayName = oPkg.PackageName || "Unknown Package";
            oSub.PackagePriority = Number(oPkg.PackagePriority) || 0;

            oSub.FeaturesArray =
                (oPkg.Features && typeof oPkg.Features === "string")
                    ? oPkg.Features.split(",")
                    : [];

            let oEndDate = new Date(oSub.EndDate);
            oEndDate.setHours(0, 0, 0, 0);

            oSub.IsCurrentlyActive =
                (oSub.SubscriptionStatus === "Active" &&
                    !isNaN(oEndDate.getTime()) &&
                    oEndDate >= oToday);

            oSub.StatusText = oSub.IsCurrentlyActive
                ? "Active"
                : (oEndDate < oToday ? "Expired" : oSub.SubscriptionStatus);

            oSub.StatusState = oSub.IsCurrentlyActive
                ? "Success"
                : (oEndDate < oToday ? "Error" : "Warning");

            // DAYS REMAINING
            let iMsRemaining = oEndDate.getTime() - oToday.getTime();

            oSub.DaysRemaining = Math.max(
                0,
                Math.ceil(iMsRemaining / (1000 * 60 * 60 * 24))
            );
        });

        // ONLY ACTIVE SUBSCRIPTIONS
        let aActiveSubscriptions = aData.filter(function (oSub) {
            return oSub.IsCurrentlyActive;
        });

        // =====================================================
        // UPGRADE BUTTON VISIBILITY BASED ON PACKAGE PRIORITY
        // =====================================================

        var iHighestPriority = Math.max(
            0,
            ...aPackages.map(function (oSub) {
                return Number(oSub.PackagePriority) || 0;
            })
        );

        aActiveSubscriptions.forEach(function (oSub) {
            oSub.ShowUpgradeButton =
                Number(oSub.PackagePriority) !== iHighestPriority;
        });

        

        // =====================================================
        // SET CUSTOMER SUBSCRIPTION MODEL
        // =====================================================

  var oJsonModel = new JSONModel(
    aActiveSubscriptions.length ? [aActiveSubscriptions[0]] : []
);

        this.getView().setModel(
            oJsonModel,
            "CustomerSubscriptionModel"
        );

    } catch (err) {

        MessageToast.show(
            err.message ||
            err.responseText ||
            "Failed to load your subscriptions"
        );

    } finally {
        this._hideBusy();
    }
},


        /* BUSY INDICATOR HELPERS */
        _showBusy: function () {
            this.getBusyDialog();
        },

        _hideBusy: function () {
            this.closeBusyDialog();
        },

        /* NORMALIZE "Basic Package" -> "Basic", "Silver Package" -> "Silver", etc. */
        _normalizePackageTier: function (sPackageName) {
            if (!sPackageName) return "";
            return sPackageName.replace(/\s*Package\s*$/i, "").trim();
        },

        /* RETURN A NUMERIC PACKAGE PRIORITY, OR null WHEN NOT AVAILABLE */
        _getPackagePriority: function (vPriority) {
            return getPackagePriority(vPriority);
        },

        /* BUILD A SAFE PDF FILENAME: Subscription_Invoice_<InvoiceNo>.pdf */
        _getSubscriptionPdfFileName: function (sInvoiceNo) {
            return (
                "Subscription_Invoice_" +
                (sInvoiceNo || "Invoice")
            ).replace(
                /[\\/:*?"<>| ]+/g,
                "_"
            ) + ".pdf";
        },

        /* GET PACKAGES (ENRICHED WITH SUBSCRIBED/NOT-SUBSCRIBED TAGS) */
       /* GET PACKAGES (WITH DISCOUNT, SUBSCRIPTION STATUS AND FREE TRIAL) */

_getPackages: async function () {
    this._showBusy();

    try {
                var UserID
                if(this.LoginModel.getProperty("/Role")==="Admin"){
                UserID=this.LoginModel.getProperty("/UserID")
                    
                }else{
                 UserID = this.LoginModel.getProperty("/Type")

                }
        const [oPkgResponse, oSubResponse] = await Promise.all([
            this.ajaxReadWithJQuery("Package",{IsActive: 1}),
            this.ajaxReadWithJQuery("Subscription", {
                UserID: UserID
            })
        ]);

        var aPackages = oPkgResponse?.data || [];
        var aMySubs = oSubResponse?.data || [];

        // SORT PACKAGES BY PRIORITY (ASCENDING) SO PLAN ACTIONS FOLLOW THE OFFER ORDER
        aPackages.sort(function (oFirst, oSecond) {
            var iFirstPriority = getPackagePriority(oFirst.PackagePriority);
            var iSecondPriority = getPackagePriority(oSecond.PackagePriority);

            if (iFirstPriority === null && iSecondPriority === null) {
                return 0;
            }

            if (iFirstPriority === null) {
                return 1;
            }

            if (iSecondPriority === null) {
                return -1;
            }

            return iFirstPriority - iSecondPriority;
        });

        this.SubScriptiondata = aMySubs;

        // =====================================================
        // TODAY'S DATE
        // =====================================================

        var oToday = new Date();
        oToday.setHours(0, 0, 0, 0);

        var fnGetDateOnly = function (vDate) {
            if (!vDate) {
                return null;
            }

            var oDate = new Date(vDate);

            if (isNaN(oDate.getTime())) {
                return null;
            }

            return Date.UTC(
                oDate.getFullYear(),
                oDate.getMonth(),
                oDate.getDate()
            );
        };

        var iTodayTimestamp = Date.UTC(
            oToday.getFullYear(),
            oToday.getMonth(),
            oToday.getDate()
        );

        // =====================================================
        // PAID SUBSCRIPTION CHECK
        // =====================================================

        var bHasPaidSubscription = aMySubs.some(function (oSub) {
            return (
                Number(oSub.FinalAmount) > 0 &&
                String(oSub.SubscriptionStatus || "").toLowerCase() === "active"
            );
        });

        // =====================================================
        // MAP SUBSCRIPTIONS AND CALCULATE USED TRIAL DAYS
        // =====================================================

        var oMySubMap = {};
        var oTrialUsedMap = {};
        var iUsedTrialDays = 0;

        aMySubs.forEach(function (oSub) {

            var sPackageID = oSub.PackageID;
            

            // Keep latest subscription record for each package
            if (!oMySubMap[sPackageID]) {

                oMySubMap[sPackageID] = oSub;

            } else {

                var iExistingTimestamp = fnGetDateOnly(
                    oMySubMap[sPackageID].CreatedAt ||
                    oMySubMap[sPackageID].StartDate
                );

                var iCurrentTimestamp = fnGetDateOnly(
                    oSub.CreatedAt ||
                    oSub.StartDate
                );

                if (
                    iCurrentTimestamp !== null &&
                    (
                        iExistingTimestamp === null ||
                        iCurrentTimestamp >= iExistingTimestamp
                    )
                ) {
                    oMySubMap[sPackageID] = oSub;
                }
            }

            // Free-trial subscription check
            var bPaymentSuccessful =
                String(oSub.PaymentStatus || "").toLowerCase() === "success";

            var bSubscriptionActive =
                String(oSub.SubscriptionStatus || "").toLowerCase() === "active";

            var bIsFreeTrial = Number(oSub.Amount) === 0;

            if (
                bIsFreeTrial &&
                (bPaymentSuccessful || bSubscriptionActive)
            ) {
                oTrialUsedMap[sPackageID] = true;
            }

            // Calculate consumed free-trial days
            if (
                bIsFreeTrial &&
                (bPaymentSuccessful || bSubscriptionActive) &&
                oSub.StartDate
            ) {

                var iStartTimestamp = fnGetDateOnly(oSub.StartDate);

                var iEndTimestamp = oSub.EndDate
                    ? fnGetDateOnly(oSub.EndDate)
                    : iTodayTimestamp;

                if (
                    iStartTimestamp !== null &&
                    iEndTimestamp !== null
                ) {

                    var iCalculationEndTimestamp = Math.min(
                        iEndTimestamp,
                        iTodayTimestamp
                    );

                    if (iCalculationEndTimestamp >= iStartTimestamp) {

                        var iConsumedDays = Math.floor(
                            (iCalculationEndTimestamp - iStartTimestamp) /
                            (1000 * 60 * 60 * 24)
                        ) + 1;

                        iUsedTrialDays += iConsumedDays;
                    }
                }
            }
        });

        // =====================================================
        // FIND HIGHEST AVAILABLE FREE-TRIAL DAYS
        // =====================================================

        var iTotalTrialDays = aPackages.reduce(function (iMax, oItem) {

            if (
                Number(oItem.IsFreeTrialAvailable) === 1 &&
                Number(oItem.FreeTrialDays) > 0
            ) {
                return Math.max(
                    iMax,
                    Number(oItem.FreeTrialDays)
                );
            }

            return iMax;

        }, 0);

        var iRemainingTrialDays = Math.max(
            0,
            iTotalTrialDays - iUsedTrialDays
        );

        // =====================================================
        // PROCESS EACH PACKAGE
        // =====================================================

        aPackages.forEach(function (oItem) {

            // FEATURES
            oItem.FeaturesArray =
                (oItem.Features && typeof oItem.Features === "string")
                    ? oItem.Features.split(",")
                    : [];

            // =================================================
            // PRICE AND DISCOUNT CALCULATION
            // =================================================

            var fOriginalPrice = Number(oItem.Price) || 0;
            var fFinalPrice = fOriginalPrice;

            var bHasDiscount = false;
            var sDiscountLabel = "";
            var bDiscountActive = false;

            if (
                oItem.DiscountType &&
                oItem.DiscountType !== "None" &&
                Number(oItem.DiscountValue) > 0
            ) {

                var oFrom = oItem.DiscountValidFrom
                    ? new Date(oItem.DiscountValidFrom)
                    : null;

                var oTo = oItem.DiscountValidTo
                    ? new Date(oItem.DiscountValidTo)
                    : null;

                if (oFrom) {
                    oFrom.setHours(0, 0, 0, 0);
                }

                if (oTo) {
                    oTo.setHours(0, 0, 0, 0);
                }

                var bAfterFrom = !oFrom || oToday >= oFrom;
                var bBeforeTo = !oTo || oToday <= oTo;

                bDiscountActive = bAfterFrom && bBeforeTo;
            }

            if (bDiscountActive) {

                bHasDiscount = true;

                if (oItem.DiscountType === "Percentage") {

                    fFinalPrice =
                        fOriginalPrice -
                        (
                            fOriginalPrice *
                            Number(oItem.DiscountValue) / 100
                        );

                    sDiscountLabel =
                        Number(oItem.DiscountValue) + "% OFF";

                } else if (oItem.DiscountType === "Flat") {

                    fFinalPrice =
                        fOriginalPrice -
                        Number(oItem.DiscountValue);

                    sDiscountLabel =
                        "₹" + Number(oItem.DiscountValue) + " OFF";
                }

                fFinalPrice = fFinalPrice < 0
                    ? 0
                    : Math.round(fFinalPrice * 100) / 100;
            }

            oItem.OriginalPrice = fOriginalPrice;
            oItem.FinalPrice = fFinalPrice;
            oItem.HasDiscount = bHasDiscount;
            oItem.DiscountLabel = sDiscountLabel;

            // =================================================
            // CUMULATIVE FREE-TRIAL ELIGIBILITY
            // =================================================

            var bTrialConfigured =
                Number(oItem.IsFreeTrialAvailable) === 1 &&
                Number(oItem.FreeTrialDays) > 0;

            var bTrialAlreadyUsed =
                !!oTrialUsedMap[oItem.PackageID];

            var iPackageTrialDays =
                Number(oItem.FreeTrialDays) || 0;

            oItem.IsTrialActive = bTrialConfigured;
            oItem.TrialUsed = bTrialAlreadyUsed;

            oItem.CanStartFreeTrial =
                bTrialConfigured &&
                !bTrialAlreadyUsed &&
                iRemainingTrialDays > 0;

            oItem.AvailableTrialDays = oItem.CanStartFreeTrial
                ? Math.min(
                    iPackageTrialDays,
                    iRemainingTrialDays
                )
                : 0;

            // =================================================
            // SUBSCRIBED / NOT SUBSCRIBED STATUS
            // =================================================

            var oMySub = oMySubMap[oItem.PackageID];

            if (oMySub) {

                var iSubscriptionEndTimestamp =
                    fnGetDateOnly(oMySub.EndDate);

                var bIsActive =
                    String(oMySub.SubscriptionStatus || "").toLowerCase() === "active" &&
                    iSubscriptionEndTimestamp !== null &&
                    iSubscriptionEndTimestamp >= iTodayTimestamp;

                oItem.IsSubscribed = true;
                oItem.IsSubscribedActive = bIsActive;

                oItem.SubscribedTagText =
                    bIsActive ? "Subscribed" : "Expired";

                oItem.SubscribedTagState =
                    bIsActive ? "Success" : "Error";

            } else {

                oItem.IsSubscribed = false;
                oItem.IsSubscribedActive = false;

                oItem.SubscribedTagText = "Not Subscribed";
                oItem.SubscribedTagState = "Information";
            }
        });

        // =====================================================
        // FIND LATEST ACTIVE SUBSCRIPTION
        // =====================================================

        var aActiveSubscriptions = aMySubs.filter(function (oSub) {

            var iEndTimestamp = fnGetDateOnly(oSub.EndDate);

            return (
                String(oSub.SubscriptionStatus || "").toLowerCase() === "active" &&
                iEndTimestamp !== null &&
                iEndTimestamp >= iTodayTimestamp
            );
        });

        // Sort by latest CreatedAt / StartDate
        aActiveSubscriptions.sort(function (a, b) {

            var iDateA = fnGetDateOnly(
                a.CreatedAt || a.StartDate
            ) || 0;

            var iDateB = fnGetDateOnly(
                b.CreatedAt || b.StartDate
            ) || 0;

            return iDateB - iDateA;
        });

        // =====================================================
        // STORE ACTIVE SUBSCRIPTION + CURRENT PACKAGE TOGETHER
        // =====================================================

        if (aActiveSubscriptions.length > 0) {

            var oActiveSub = aActiveSubscriptions[0];

            var oCurrentPackage = aPackages.find(function (oPkg) {
                return (
                    String(oPkg.PackageID) ===
                    String(oActiveSub.PackageID)
                );
            });

            if (oCurrentPackage) {

                // Package fields + Subscription fields
                // Subscription fields take priority if names clash
                this.PackageName=oCurrentPackage.PackageName
                this._oSubscriptionToUpgrade = {
                    ...oCurrentPackage,
                    ...oActiveSub
                };

            } else {

                console.warn(
                    "Package not found for active subscription:",
                    oActiveSub.PackageID
                );

                this._oSubscriptionToUpgrade = {
                    ...oActiveSub,
                    PackageDetails: null
                };
            }

        } else {

            this._oSubscriptionToUpgrade = null;
        }

        console.log(
            "Active Subscription + Current Package:",
            this._oSubscriptionToUpgrade
        );

        // =====================================================
        // UPDATE PAGE MODE MODEL
        // =====================================================

        var oPageModeModel = this.getView().getModel("PageModeModel");

        if (oPageModeModel) {
            oPageModeModel.setProperty(
                "/IsUpgradeMode",
                this.sPath === "UpgardeSubscription" &&
                !!this._oSubscriptionToUpgrade
            );
        }

        // =====================================================
        // SUBSCRIPTION CHECK MODEL
        // =====================================================

        this.getView().setModel(
            new JSONModel({
                HasPaidSubscription: bHasPaidSubscription,
                UsedTrialDays: iUsedTrialDays,
                RemainingTrialDays: iRemainingTrialDays,
                MaxTrialDays: iTotalTrialDays
            }),
            "SubscriptionCheckModel"
        );

        // =====================================================
        // SET PACKAGE MODEL
        // =====================================================

        this.getView().setModel(
            new JSONModel(aPackages),
            "packageModel"
        );

        console.log("Maximum Trial Days:", iTotalTrialDays);
        console.log("Used Trial Days:", iUsedTrialDays);
        console.log("Remaining Trial Days:", iRemainingTrialDays);
        console.log("Package Trial Details:", aPackages);

    } catch (e) {

        console.error("Get Packages Error:", e);
        MessageToast.show("Failed to load packages");

    } finally {

        this._hideBusy();
    }
},

        _getLocalDateString: function (oDate) {

    var year = oDate.getFullYear();
    var month = String(oDate.getMonth() + 1).padStart(2, "0");
    var day = String(oDate.getDate()).padStart(2, "0");

    return year + "-" + month + "-" + day;
},

_addDaysToDate: function (oDate, iDays) {

    return new Date(
        oDate.getFullYear(),
        oDate.getMonth(),
        oDate.getDate() + iDays
    );
},

        /* BUILD PRORATION DATA FROM THE SUBSCRIPTION BEING UPGRADED */
        _buildUpgradeContext: function () {
            let oOldSub = this._oSubscriptionToUpgrade;

            let oPackageModel = this.getView().getModel("packageModel");
             var GSt=this.getView().getModel("CompanyDetailsModel").getData()[0].GSTPercentage 

            let aPackages = oPackageModel.getData() || [];
            let oOldPkg = aPackages.find(function (p) { return p.PackageID === oOldSub.PackageID; }) || {};

            let oToday = new Date();
            oToday.setHours(0, 0, 0, 0);
            let oEndDate = new Date(oOldSub.EndDate);
            oEndDate.setHours(0, 0, 0, 0);

            let iRemainingDays = Math.max(0, Math.ceil((oEndDate - oToday) / (1000 * 60 * 60 * 24))+1);

            // NOTE: assumes DurationDays comes from the Package master (oOldPkg.DurationDays).
            // If Subscription itself stores its own DurationDays, use oOldSub.DurationDays instead.
            let iOldDuration = Number(oOldPkg.DurationDays) || 1;
            let fOldAmount = Number(oOldSub.FinalAmount) || 0;
            let fOAmount = Number(oOldSub.Amount) || 0;


            let fDailyRate = fOldAmount / iOldDuration;

         let fUnusedValue = 0;

if (iRemainingDays >= iOldDuration) {
    fUnusedValue = Number(fOldAmount.toFixed(2));
} else {
    // fUnusedValue = Number((
    //     (fOldAmount / iOldDuration) * iRemainingDays
    // ).toFixed(2));
 let fDailyUsage = (
    Number(oOldPkg.FinalPrice) +
    (Number(oOldPkg.FinalPrice) * GSt / 100)
) / Number(oOldPkg.DurationDays);

fUnusedValue = Number(
    (fOldAmount - fDailyUsage).toFixed(2)
);
}

            this.getView().getModel("upgradeModel").setData({
                SubscriptionID: oOldSub.SubscriptionID,
                OldPackageID: oOldSub.PackageID,
                OldPackageName: oOldPkg.PackageName || "Current Plan",
                OldPackagePriority: this._getPackagePriority(
                    oOldPkg.PackagePriority ?? oOldSub.PackagePriority
                ),
                OldEndDate: Formatter.formatDate(oOldSub.EndDate) || "",
                OldAmount: fOldAmount,
                RemainingDays: iRemainingDays,
                DurationDays:iOldDuration,
                UnusedValue: fUnusedValue,
                fOAmount:fOAmount
            });

            // REFLECT UPGRADE MODE IN PageModeModel NOW THAT WE HAVE CONTEXT
            this.getView().getModel("PageModeModel").setProperty("/IsUpgradeMode", true);
        },

        /* SUBSCRIBE BUTTON (BRANCHES TO UPGRADE FLOW WHEN APPLICABLE) */
        onSubscribe: function (oEvent) {
            var sButtonId = oEvent.getSource().getId().split("--")[2].split('-')[0];
            var oData = oEvent.getSource().getBindingContext("packageModel").getObject();
            this.selectedPackage = oData;

            let bIsUpgrade = this.getView().getModel("PageModeModel").getProperty("/IsUpgradeMode");

            if (bIsUpgrade) {
                this._confirmUpgrade(oData,sButtonId);
            } else {
                this.onPayNow(oData,sButtonId);
            }
        },

        /* ===================== NORMAL (FIRST-TIME) SUBSCRIBE FLOW ===================== */

        /* CREATE SUBSCRIPTION + ORDER */
       
    



onPayNow: async function (oPackage, sButtonId) {
    this._showBusy();

    try {
        var sUserID = this.LoginModel.getProperty("/UserID");

        // Fetch previous subscriptions
        var oData = await this.ajaxReadWithJQuery("Subscription", {
            UserID: sUserID
        });

        var aSubscriptions = oData?.data || [];
        var iTotalFreeTrialDaysUsed = 0;

        // Convert date to UTC
        var fnGetUTCDate = function (sDate) {
            var aParts = String(sDate).split("T")[0].split("-");

            return Date.UTC(
                Number(aParts[0]),
                Number(aParts[1]) - 1,
                Number(aParts[2])
            );
        };

        // Calculate previously used free trial days
        var oToday = new Date();

        var iToday = Date.UTC(
            oToday.getFullYear(),
            oToday.getMonth(),
            oToday.getDate()
        );

        aSubscriptions.forEach(function (oSub) {

            if (Number(oSub.Amount) !== 0) {
                return;
            }

            if (!oSub.StartDate || !oSub.EndDate) {
                return;
            }

            var iStart = fnGetUTCDate(oSub.StartDate);
            var iEnd = fnGetUTCDate(oSub.EndDate);

            var iUsedDays = Math.max(
                0,
                Math.round(
                    (Math.min(iToday, iEnd) - iStart) / 86400000
                )
            );

            iTotalFreeTrialDaysUsed += iUsedDays;
        });

        // Calculate remaining trial days
        var iPackageTrialDays = Number(oPackage.FreeTrialDays) || 0;

        var bTrialConfigured =
            (
                Number(oPackage.IsFreeTrialAvailable) === 1 ||
                oPackage.IsFreeTrialAvailable === true
            ) && iPackageTrialDays > 0;

        var iRemainingTrialDays = bTrialConfigured
            ? Math.max(0, iPackageTrialDays - iTotalFreeTrialDaysUsed)
            : 0;

        // Calculate package amount
        var fAmount = Number(
            oPackage.FinalPrice ?? oPackage.Price
        ) || 0;

        // GST Calculation
        var oCompanyData = this.getView()
            .getModel("CompanyDetailsModel")
            .getData();

        var fGSTPercentage = Number(oCompanyData[0]?.GSTPercentage) || 0;

        var fGSTAmount = fAmount * (fGSTPercentage / 100);

        var fAmountWithGST = Number(
            (fAmount + fGSTAmount).toFixed(2)
        );

        // Discount Calculation
        var fDiscountAmount = Number(
            (Number(oPackage.OriginalPrice || 0) -
                Number(oPackage.FinalPrice || 0)).toFixed(2)
        );

        // Format Date
        var fnFormatDate = function (oDate) {
            var y = oDate.getFullYear();
            var m = String(oDate.getMonth() + 1).padStart(2, "0");
            var d = String(oDate.getDate()).padStart(2, "0");

            return d + "-" + m + "-" + y;
        };

        this._hideBusy();

        // =====================================
        // FREE TRIAL AVAILABLE
        // =====================================
        if (
            iRemainingTrialDays > 0 &&
            sButtonId === "idFreeTrialBtn"
        ) {

            var oTrialStartDate = new Date();
            oTrialStartDate.setHours(0, 0, 0, 0);

            var oTrialEndDate = new Date(oTrialStartDate);

            oTrialEndDate.setDate(
                oTrialEndDate.getDate() + iRemainingTrialDays - 1
            );

            // Create Detail Row
            var fnCreateRow = function (sLabel, sValue) {

                return new sap.m.FlexBox({
                    justifyContent: "SpaceBetween",
                    alignItems: "Center",
                    width: "100%",
                    items: [
                        new sap.m.Text({
                            text: sLabel
                        }).addStyleClass("trialMutedLabel"),

                        new sap.m.Text({
                            text: sValue
                        }).addStyleClass("trialBoldValue")
                    ]
                }).addStyleClass("trialDetailRow");
            };

            // Create Dialog
            var oDialog = new sap.m.Dialog({
                contentWidth: "480px",
                contentHeight: "auto",
                resizable: false,
                draggable: false,
                showHeader: false,

                customHeader: new sap.m.Bar({
                    contentLeft: [
                        new sap.m.Title({
                            text: "Subscription Details",
                            level: "H4"
                        }).addStyleClass("trialDialogTitle")
                    ],

                    contentRight: [
                        new sap.m.Text({
                            text: "Trial Available"
                        }).addStyleClass("trialBadgeGreen1")
                    ]
                }).addStyleClass("trialCustomHeader"),

                content: [

                    new sap.m.VBox({
                        width: "100%",
                        items: [

                            // Package Name
                            new sap.m.Title({
                                text: oPackage.PackageName,
                                level: "H2"
                            }).addStyleClass("trialPackageTitle"),

                            // Divider
                            new sap.m.HBox()
                                .addStyleClass("trialDivider"),

                            // Trial Usage
                            fnCreateRow(
                                "Previously Used Free Trial",
                                iTotalFreeTrialDaysUsed + " Days"
                            ),

                            fnCreateRow(
                                "Available Free Trial",
                                iRemainingTrialDays + " Days"
                            ),

                            // Divider
                            new sap.m.HBox()
                                .addStyleClass("trialDivider"),

                            // Section Heading
                            new sap.m.Title({
                                text: "Free Trial Period",
                                level: "H5"
                            }).addStyleClass("trialSectionTitle"),

                            // Trial Dates
                            fnCreateRow(
                                "Trial Start Date",
                                fnFormatDate(oTrialStartDate)
                            ),

                            fnCreateRow(
                                "Trial End Date",
                                fnFormatDate(oTrialEndDate)
                            ),

                            // Bottom Badge
                            new sap.m.HBox({
                                justifyContent: "Center",
                                items: [
                                    new sap.m.Text({
                                        text: iRemainingTrialDays +
                                            " - Days Free Trial"
                                    }).addStyleClass("trialBadgeGreen")
                                ]
                            }).addStyleClass("trialBottomBadgeWrap")

                        ]
                    }).addStyleClass("trialDialogBody")

                ],

                buttons: [

                    // Start Free Trial
                    new sap.m.Button({
                        text: "Start Free Trial",
                        type: "Emphasized",

                        press: function () {

                            oDialog.close();

                            this._activateSubscription(
                                oPackage,
                                0,
                                0,
                                iRemainingTrialDays
                            );

                        }.bind(this)

                    }).addStyleClass("myUnifiedBtn"),

                    // Cancel
                    new sap.m.Button({
                        text: "Cancel",
                        type: "Emphasized",

                        press: function () {
                            oDialog.close();
                        }

                    }).addStyleClass("myUnifiedBtn")

                ],

                afterClose: function () {
                    oDialog.destroy();
                }

            }).addStyleClass("trialDarkDialog");

            oDialog.open();

        } else {

            // =====================================
            // NO FREE TRIAL - DIRECT PAYMENT
            // =====================================

            this._activateSubscription(
                oPackage,
                fAmountWithGST,
                fDiscountAmount,
                0
            );
        }

    } catch (error) {

        console.error("Subscription Error:", error);

        MessageToast.show("Something went wrong");

    } finally {

        this._hideBusy();
    }
},


// =====================================
// CREATE SUBSCRIPTION AND PROCESS PAYMENT
// =====================================
_activateSubscription: async function (
    oPackage,
    fAmount,
    fDiscountAmount,
    iTrialDays
) {
    this._showBusy();

    try {

        var bIsFreeTrial = Number(iTrialDays) > 0;

        var oStartDate = new Date();
        oStartDate.setHours(0, 0, 0, 0);

        var iDurationDays = bIsFreeTrial
            ? Number(iTrialDays)
            : Number(oPackage.DurationDays);

        var oEndDate = new Date(oStartDate);
        oEndDate.setDate(
            oEndDate.getDate() + iDurationDays - 1
        );

        var fnFormatDate = function (oDate) {
            var y = oDate.getFullYear();
            var m = String(oDate.getMonth() + 1).padStart(2, "0");
            var d = String(oDate.getDate()).padStart(2, "0");

            return y + "-" + m + "-" + d;
        };
        var mobileNo=this.getView().getModel("CompanyDetailsModel").getData()[0].mobileNo 

        var oPayload = {
            data: {
                PackageID: oPackage.PackageID,
                UserID: this.LoginModel.getProperty("/Role")==="Admin" ? this.LoginModel.getProperty("/UserID") : this.LoginModel.getProperty("/Type") || "",
                UserName: this.LoginModel.getProperty("/UserName") || "",
                StartDate: fnFormatDate(oStartDate),
                EndDate: fnFormatDate(oEndDate),
                Amount: fAmount,
                FinalAmount: fAmount,
                DiscountAmount: fDiscountAmount,
                IsTrial:bIsFreeTrial ? 1 : 0,
                SubscriptionStatus: bIsFreeTrial ? "Active" : "Pending",
                PaymentStatus: bIsFreeTrial ? "Pending" : "Sucesss",
                PackageName: oPackage.PackageName || "",
                EmailID: this.LoginModel.getProperty("/EmailID") || "",
                Update: false,
                LoginRole: this.selectedPackage.PreferredPackage || "",
                mobileNo: mobileNo,
                TrialDays: `${iTrialDays} Days`
            }
        };

        // Create subscription
        this.oSubResult=oPayload
        var oSubResult = await this.ajaxCreateWithJQuery(
            "Subscription",
            oPayload
        );

        if (!oSubResult.success) {
            MessageToast.show("Subscription creation failed");
            return;
        }

        this.SubscriptionID = oSubResult.SubscriptionID;

        // FREE TRIAL
        if (bIsFreeTrial) {

            MessageBox.success(
                "Your " + iTrialDays +
                "-days free trial for " +
                oPackage.PackageName +
                " has been activated successfully!",
                {
                    title: "Free Trial Activated",
                    actions: [MessageBox.Action.OK],
                    styleClass: "myUnifiedBtn",


                    onClose: function (oAction) {
                        if (oAction === MessageBox.Action.OK) {
                            this.getOwnerComponent()
                                .getRouter()
                                .navTo("TilePage");
                        }
                    }.bind(this)
                }
            );

            return;
        }

        // PAID SUBSCRIPTION - RAZORPAY
        var oOrderResult = await this.ajaxCreateWithJQuery(
            "create-order",
            {
                amount: fAmount
            }
        );

        if (oOrderResult.success) {
            this.openRazorpay(oOrderResult.data);
        } else {
            MessageToast.show("Payment order creation failed");
        }

    } catch (error) {

        console.error("Subscription Activation Error:", error);
        MessageToast.show("Something went wrong");

    } finally {

        this._hideBusy();
    }
},





        /* RAZORPAY PAYMENT (NEW SUBSCRIPTION) */
        openRazorpay: function (order) {
            const that = this;
            const options = {
                key: "rzp_test_U7VUrMaqvbyU5D",
                amount: order.amount,
                currency: order.currency,
                name: "StayVriksha",
                description: "Package Subscription",
                order_id: order.id,

                handler: async function (response) {
                    try {
                        that._showBusy();
                        const verifyResult = await that.ajaxCreateWithJQuery("verify-payment", response);
                        if (verifyResult.success) {

                            var PaymentPayload = {
                                data: {
                                    SubscriptionID: that.SubscriptionID,
                                    TransactionID: response.razorpay_payment_id,
                                    Amount: order.amount / 100,
                                    PaymentMethod: "UPI",
                                    PaymentGateway: "Razorpay",
                                    PaymentStatus: "Success",
                                    PaymentDate: new Date(),
                                    GatewayResponse: JSON.stringify(response),
                                    LoginRole: that.selectedPackage.PreferredPackage || "",
                                    UserID: that.LoginModel.getProperty("/UserID") || "",
                                    UserName: that.LoginModel.getProperty("/UserName") || "",
                                    StartDate: that.oSubResult.data.StartDate,
                                    EndDate: that.oSubResult.data.EndDate,
                                    PackageName: that.selectedPackage.PackageName || "",
                                    SubscriptionStatus: "Active",
                                    EmailID: that.LoginModel.getProperty("/EmailID") || "",
                                    TotalAmount: order.amount / 100,
                                    Update:false
                                      
                                }
                            };
                           var pdfBase64 = await that.CID_onPressGeneratePdf(PaymentPayload);
                             PaymentPayload.data.pdfAttachment = {
                                               fileName: that._getSubscriptionPdfFileName(that.Res_no),
                                               mimeType: "application/pdf",
                                               content: pdfBase64
                                                };
                                    PaymentPayload.data.InvNo=that.Res_no 

                         await that.ajaxCreateWithJQuery("SubscriptionPayment", PaymentPayload);
                            var oCompanyData = that.getView()
            .getModel("CompanyDetailsModel")
            .getData();

        var fGSTPercentage = Number(oCompanyData[0]?.GSTPercentage) || 0;

        var fGSTAmount = that.selectedPackage.Price * (fGSTPercentage / 100);

      
                         var InvoicePayload = {
    InvoiceHeader: {
        InvoiceNo: that.Res_no,
        SubscriptionID: that.SubscriptionID,
        InvoiceDate: new Date().toISOString().split("T")[0],
        SubTotal: Number(that.selectedPackage.Price) - that.oSubResult.data.DiscountAmount,
        UserID: that.LoginModel.getProperty("/UserID") || "",
        CGST: that.selectedPackage.GSTType==="IGST"? 0 : fGSTAmount/2 ,
        SGST: that.selectedPackage.GSTType==="IGST"? 0 : fGSTAmount/2 ,
        IGST: that.selectedPackage.GSTType==="IGST"? fGSTAmount : 0,
        GSTPercentage: fGSTPercentage,
        GrandTotal: order.amount / 100,
        Status: "Payment Received",
        CreatedAt: new Date(),
        RecievedAmount:order.amount / 100,
    },

    InvoiceItems: [
        {
            Particulars: that.selectedPackage.PackageName + " - StayVriksha Package",
            SAC: "996322",
            GSTApplicable: "Yes",
            Unit:"Fix",
            StartDate: that.oSubResult.data.StartDate,
            EndDate: that.oSubResult.data.EndDate,
            GrossPrice: Number(that.selectedPackage.Price),
            Duration: that.selectedPackage.Duration,
            Discount: that.oSubResult.data.DiscountAmount,
            Total: Number(that.selectedPackage.Price) - that.oSubResult.data.DiscountAmount
        }
    ]
};
 that.ajaxCreateWithJQuery("SubscriptionInvoice", InvoicePayload);
                              that._hideBusy();

                            MessageToast.show("Subscription Activated Successfully");

                              setTimeout(() => {
                                 that.getOwnerComponent().getRouter().navTo("TilePage");
                                 }, 1500);
                        } else {
                            MessageToast.show("Payment Verification Failed");
                        }
                    } catch (error) {
                        MessageToast.show("Payment Failed");
                    } 
                },
               
                theme: {
                    color: "#673ab7"
                },
                   modal: {
            ondismiss: function () {
                that._hideBusy();
                MessageToast.show("Payment Cancelled");
            }
        },

        theme: {
            color: "#673ab7"
        }
            };
            const rzp = new Razorpay(options);
            rzp.open();
        },
     _getFinancialNumber:async function (oSubscription) {

    var dStartDate = new Date(oSubscription.StartDate);

    var iYear = dStartDate.getFullYear();
    var iMonth = dStartDate.getMonth();

    // Financial year starts in April
    var iFinancialYearStart = iMonth >= 3 ? iYear : iYear - 1;

    var sFinancialYear =
        iFinancialYearStart + "/" +
        String(iFinancialYearStart + 1).slice(-2);

    // Financial year date range
    var dFinancialStart = new Date(iFinancialYearStart, 3, 1);
    var dFinancialEnd = new Date(iFinancialYearStart + 1, 2, 31);

    var filter = {
        StartDate: dFinancialStart.toISOString().split('T')[0],
        EndDate: dFinancialEnd.toISOString().split('T')[0]
    };

    // Get subscription payments within financial year
    const SubscriptionPayment =await this.ajaxReadWithJQuery("SubscriptionPayment", filter) || [];

    var iCount = SubscriptionPayment.data.length + 1;

    return sFinancialYear + "-" + String(iCount).padStart(3, "0");
},
       

CID_onPressGeneratePdf: async function (PaymentPayload) {
    try {
        this.getBusyDialog();

        const { jsPDF } = window.jspdf;
        const oView = this.getView();
        const oModel = oView.getModel("LoginModel").getData();
        var SubscriptionID=PaymentPayload.data.SubscriptionID
        // Package and subscription details
        const oPackage = this.selectedPackage || {};
        let oSubscription;
        if(PaymentPayload.data?.Update){
         oSubscription = this.upgradePayload || {};

        }else{
         oSubscription = this.oSubResult?.data || {};
        }

        var Res_no = await this._getFinancialNumber(oSubscription);
         this.Res_no=Res_no
        // Other invoice details
        const sBranchName = this.sBranchName || "StayVriksha";

        // let filter = { companyCode: "KT001" };

        // const oCompanyDetailsModel =
        //     await this.ajaxReadWithJQuery("CompanyCodeDetails", filter);

        // var CompanyData = oCompanyDetailsModel?.data?.[0];

        var CompanyData=this.getView().getModel("CompanyDetailsModel").getData()[0]

        const margin = 15;

        const doc = new jsPDF({
            orientation: "portrait",
            unit: "mm",
            format: "a4"
        });

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const usableWidth = pageWidth - (2 * margin);

        let currentY = 0;

        // =========================================
        // AMOUNT CALCULATIONS
        // =========================================

        const fGrossPrice = Number(oPackage.Price) || 0;
        const fDiscount = Number(oSubscription.DiscountAmount) || 0;

        const fSubTotal = fGrossPrice - fDiscount;

        // CGST and SGST 9%
        const fCGST = fSubTotal * (CompanyData.GSTPercentage / 200);
        const fSGST = fSubTotal * (CompanyData.GSTPercentage / 200);

        var fGrandTotal =fSubTotal + fCGST + fSGST

        const sCurrency =
            oSubscription.Currency ||
            PaymentPayload?.Currency ||
            "INR";

        const formatAmount = function (value) {
            return Formatter.fromatNumber(
                Number(value || 0).toFixed(2)
            );
        };

        const formatInvoiceDate = function (value) {
            if (!value) {
                return "-";
            }

            var oDate = new Date(value);

            if (isNaN(oDate.getTime())) {
                return "-";
            }

            var dd = String(oDate.getDate()).padStart(2, "0");
            var mm = String(oDate.getMonth() + 1).padStart(2, "0");
            var yyyy = oDate.getFullYear();

            return dd + "/" + mm + "/" + yyyy;
        };

        // =========================================
        // HEADER
        // =========================================

        const headerMargin = 25.4;

        doc.setFontSize(14);
        doc.setFont("times", "bold");

        doc.text(
            "TAX - INVOICE",
            pageWidth - 18,
            headerMargin,
            { align: "right" }
        );

        // Branch Name
        // doc.setFont("times", "bold").setFontSize(14);

        // if (sBranchName) {
        //     doc.text("StayVriksha", margin, headerMargin);
        // }

        // Company Image
        const companyImage =
            CompanyData.companylogo;

        if (companyImage?.data && Array.isArray(companyImage.data)) {

            const binary = new Uint8Array(companyImage.data);

            let binaryString = "";

            binary.forEach(byte => {
                binaryString += String.fromCharCode(byte);
            });

            const base64Image = btoa(binaryString);

            const imgData = "data:image/png;base64," + base64Image;

            doc.addImage(
                imgData,
                "PNG",
                margin,
                headerMargin - 4,
                40,
                30  
            );
        }

        // =========================================
        // INVOICE DETAILS
        // =========================================

        const detailsStartY = headerMargin + 10;
        const rowHeight = 6.5;

        const columnWidths = [40, 40];

        const rightAlignX =
            pageWidth - 23 - columnWidths[0] - columnWidths[1];

        doc.setFontSize(12).setFont("times", "bold");

        const detailsTable = [
               {
                label: "Subscription ID :",
                value: SubscriptionID || "-"
            },
            {
                label: "Invoice No :",
                value: Res_no || "-"
            },
            {
                label: "Date :",
                value: formatInvoiceDate(oSubscription.StartDate)
            }
        ];

        currentY = detailsStartY;

        detailsTable.forEach(function (row) {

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

            currentY += rowHeight;
        });

        // =========================================
        // CUSTOMER DETAILS
        // =========================================

        currentY += 15;

        doc.setFont("times", "bold").setFontSize(11);
        doc.text("To,", margin, currentY);

        currentY += 5;

        doc.setFont("times", "normal").setFontSize(12);

        if (oModel.CustomerName || oModel.UserName) {

            doc.text(
                `Name : ${oModel.UserName || oModel.CustomerName}`,
                margin,
                currentY
            );

            currentY += 5;
        }

        if (oModel.PermanentAddress || oModel.Address) {

            const sAddress =
                oModel.Address || oModel.PermanentAddress;

            const addressLines = doc.splitTextToSize(
                sAddress,
                usableWidth / 2 - 10
            );

            doc.text(addressLines, margin, currentY);

            currentY += addressLines.length * 5;
        }

        if (oModel.MobileNo) {

            doc.text(
                `Mobile No : ${oModel.MobileNo}`,
                margin,
                currentY
            );

            currentY += 5;
        }

        if (oModel.CustomerEmail || oModel.EmailID) {

            doc.text(
                `Email : ${oModel.EmailID || oModel.CustomerEmail}`,
                margin,
                currentY
            );

            currentY += 5;
        }

        currentY += 8;

        // =========================================
        // FIRST TABLE - PACKAGE DETAILS
        // =========================================

        const packageHead = [
            [
                "Sl.No.",
                "Package Name",
                "Start Date",
                "End Date",
                "Gross Price",
                "Discount",
                "Total"
            ]
        ];

        const packageBody = [
            [
                1,
                oPackage.PackageName || "-",
                formatInvoiceDate(oSubscription.StartDate),
                formatInvoiceDate(oSubscription.EndDate),
                formatAmount(fGrossPrice),
                formatAmount(fDiscount),
                formatAmount(fSubTotal)
            ]
        ];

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
                cellPadding: 2.5,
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
                0: {
                    cellWidth: 15,
                    halign: "center"
                },
                1: {
                    cellWidth: 35,
                    halign: "left"
                },
                2: {
                    cellWidth: 27,
                    halign: "center"
                },
                3: {
                    cellWidth: 27,
                    halign: "center"
                },
                4: {
                    cellWidth: 29,
                    halign: "right"
                },
                5: {
                    cellWidth: 25,
                    halign: "right"
                },
                6: {
                    cellWidth: 27,
                    halign: "right"
                }
            }
        });

        currentY = doc.lastAutoTable.finalY + 8;

        // =========================================
        // SECOND TABLE - PRICE SUMMARY
        // =========================================
        let summaryBody;
        const sGSTIN = this.getView()
    .getModel("LoginModel")
    .getProperty("/GSTIN") || "";


    if (sGSTIN?.substring(0, 2) === "29") {
        oPackage.GSTType = "CGST/SGST";
            summaryBody = [
            [
                `Sub-Total (${sCurrency}) :`,
                formatAmount(fSubTotal)
            ],
            [
                `CGST (${CompanyData.GSTPercentage / 2}%) (${sCurrency}) :`,
                 formatAmount(fCGST)
            ],
            [
                `SGST (${CompanyData.GSTPercentage / 2}%) (${sCurrency}) :`,
                 formatAmount(fSGST)
            ]
        ];
    }else if(CompanyData.gstin.substring(0, 2) === "29" && (sGSTIN.substring(0, 2) === "29" || sGSTIN==="")){
        oPackage.GSTType = "CGST/SGST";
             summaryBody = [
            [
                `Sub-Total (${sCurrency}) :`,
                formatAmount(fSubTotal)
            ],
            [
                `CGST (${CompanyData.GSTPercentage / 2}%) (${sCurrency}) :`,
                 formatAmount(fCGST)
            ],
            [
                `SGST (${CompanyData.GSTPercentage / 2}%) (${sCurrency}) :`,
                 formatAmount(fSGST)
            ]
        ];
    }else {
        oPackage.GSTType = "IGST";
             summaryBody = [
            [
                `Sub-Total (${sCurrency}) :`,
                formatAmount(fSubTotal)
            ],
            [
                `IGST (${CompanyData.GSTPercentage}%) (${sCurrency}) :`,
                formatAmount(fCGST+fCGST)
            ],
          
        ];
    }
     

        if(PaymentPayload.data?.Update && this.UnusedValue > 0){
            summaryBody.push([
                `Balance Amount (${sCurrency}) :`,
                formatAmount(this.UnusedValue)
            ]);
            fGrandTotal=Number(fGrandTotal)-Number(this.UnusedValue)
        }
        

        const totalRowIndex = summaryBody.length;

        summaryBody.push([
            `Grand Total (${sCurrency}) :`,
            formatAmount(fGrandTotal)
        ]);

        doc.autoTable({
            startY: currentY,
            head: [],
            body: summaryBody,
            theme: "plain",
            pageBreak: "auto",
            rowPageBreak: "auto",

            styles: {
                font: "times",
                fontSize: 11,
                halign: "right",
                cellPadding: 2.5,
                overflow: "ellipsize"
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

        currentY = doc.lastAutoTable.finalY + 10;

        // =========================================
        // AMOUNT IN WORDS
        // =========================================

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
        doc.setFontSize(11);

        const words = await this.convertNumberToWords(
            fGrandTotal,
            sCurrency
        );

        const amountLines = doc.splitTextToSize(
            words || "",
            usableWidth
        );

        doc.text(amountLines, margin, currentY);

        currentY += amountLines.length * 5 + 10;

        // =========================================
        // THIRD TABLE - TRANSACTION HISTORY
        // =========================================

        const aTransactions = Array.isArray(PaymentPayload?.data)
            ? PaymentPayload.data
            : PaymentPayload?.data
                ? [PaymentPayload.data]
                : [];

        if (currentY + 40 > pageHeight - 35) {
            doc.addPage();
            currentY = 20;
        }

        doc.setFont("times", "bold").setFontSize(11);

        doc.text(
            "Transaction History",
            margin,
            currentY
        );

        currentY += 6;

        // Sort latest transactions first
        aTransactions.sort(function (a, b) {
            return new Date(b.PaymentDate) - new Date(a.PaymentDate);
        });

        const transactionBody = aTransactions.length > 0
            ? aTransactions.map(function (item, index) {

                return [
                    index + 1,
                    formatInvoiceDate(item.PaymentDate),
                    item.PaymentMethod || "-",
                    item.TransactionID || "-",
                    formatAmount(item.Amount),
                    item.Currency || sCurrency
                ];
            })
            : [
                [
                    "-",
                    "-",
                    "-",
                    "-",
                    "No transactions found",
                    "-"
                ]
            ];

        doc.autoTable({
            startY: currentY,

            head: [[
                "Sl.No.",
                "Date",
                "Payment Type",
                "Transaction ID",
                "Amount",
                "Currency"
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
                0: {
                    cellWidth: 15
                },
                1: {
                    cellWidth: 23
                },
                2: {
                    cellWidth: 32
                },
                3: {
                    cellWidth: 48
                },
                4: {
                    cellWidth: 28,
                    halign: "right"
                },
                5: {
                    cellWidth: 39
                }
            }
        });

        currentY = doc.lastAutoTable.finalY + 10;

        // =========================================
        // THANK YOU MESSAGE
        // =========================================

// =========================================
// THANK YOU - LEFT & SIGNATURE - RIGHT
// =========================================
const signatureHeight = 45;

if (currentY + signatureHeight > pageHeight - 35) {
    doc.addPage();
    currentY = 20;
}

currentY += 5;

const signatureRightX = pageWidth - margin;

// RIGHT SIDE - COMPANY NAME
doc.setFont("helvetica", "bold");
doc.setFontSize(10);

doc.text(
    "For: " + (CompanyData.companyName || ""),
    signatureRightX,
    currentY + 5,
    { align: "right" }
);

// SIGNATURE IMAGE
const signatureData = CompanyData.signature;

if (signatureData) {
    let signatureImg = signatureData;

    if (
        typeof signatureData === "object" &&
        signatureData.type === "Buffer" &&
        Array.isArray(signatureData.data)
    ) {
        const signatureBinary = new Uint8Array(signatureData.data);
        let signatureString = "";

        for (let j = 0; j < signatureBinary.length; j++) {
            signatureString += String.fromCharCode(signatureBinary[j]);
        }

        signatureImg = "data:image/png;base64," + btoa(signatureString);

    } else if (
        typeof signatureData === "string" &&
        !signatureData.startsWith("data:image/")
    ) {
        signatureImg = "data:image/png;base64," + signatureData;
    }

    doc.addImage(
        signatureImg,
        "PNG",
        signatureRightX - 35,
        currentY + 7,
        40,
        12
    );
}

// HEAD OF COMPANY
doc.setFont("helvetica", "bold");
doc.setFontSize(10);

doc.text(
    CompanyData.headOfCompany || "",
    signatureRightX,
    currentY + 23,
    { align: "right" }
);

// LEFT SIDE - THANK YOU
doc.setFont("times", "normal");
doc.setFontSize(11);

doc.text(
    "Thank you for choosing us.",
    margin,
    currentY + 30,
    { align: "left" }
);

// RIGHT SIDE - DESIGNATION (SAME ROW AS THANK YOU)
doc.setFont("helvetica", "normal");
doc.setFontSize(9);

doc.text(
    CompanyData.designation || "",
    signatureRightX,
    currentY + 28,
    { align: "right" }
);

currentY += signatureHeight;


        // =========================================
        // FOOTER ON ALL PAGES
        // =========================================

        const totalPages = doc.internal.getNumberOfPages();

        if (CompanyData) {

            for (let i = 1; i <= totalPages; i++) {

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
        }

        // =========================================
        // RETURN PDF IN BASE64
        // =========================================

        const sCustomerName =
            oModel.CustomerName || oModel.UserName || "Customer";

        const sInvoiceNo = oModel.InvNo || "Invoice";

        // Generate PDF Base64 Data URI
        const sPdfBase64 = doc.output("datauristring");

        // Extract only Base64 content
        const sBase64 = sPdfBase64.split(",")[1];   

        // Return PDF object
        return {
            Base64: sBase64
        };

    } catch (error) {

        console.error("Invoice PDF Generation Error:", error);

        MessageToast.show(
            error.message ||
            error.responseText ||
            "Unable to generate invoice."
        );

        return null;

    }
},

 addFooter: function (doc, oCompanyDetailsModel, pageWidth, pageHeight, currentPage, totalPages) {
                const footerHeight = 18;
                const footerYPosition = pageHeight - footerHeight;
                const footerWidth = pageWidth;

                const company = oCompanyDetailsModel;

                // Grey footer background
                doc.setFillColor(15, 153, 166);
                doc.rect(0, footerYPosition, footerWidth, footerHeight, 'F');

                doc.setFont("helvetica", "normal");
                doc.setTextColor(255, 255, 255); // White text

                const textYPosition = footerYPosition + 5;
                const lineHeight = 5;
                let currentYPosition = textYPosition;

                // Jurisdiction line
                if (company && company.city) {
                    doc.setFontSize(8);
                    doc.text(`SUBJECT TO ${company.city.toUpperCase()} JURISDICTION`, footerWidth / 2, currentYPosition, {
                        align: 'center'
                    });
                    currentYPosition += lineHeight;
                }

                // GSTIN
                if (company) {
                    doc.setFontSize(10);

                    const gstValue = company?.gstin || "NA";

                    // Give extra right margin only for "NA"
                    const rightMargin = gstValue === "NA" ? 18 : 5;

                    doc.text(
                        `GSTIN : ${gstValue}`,
                        footerWidth - rightMargin,
                        currentYPosition,
                        { align: "right" }
                    );
                }

                if (company && company.longAddress) {
                    doc.setFontSize(10);

                    // Combine address + mobile at the end
                    let fullAddress = company.longAddress;
                    if (company.mobileNo) {
                        fullAddress += `, Mobile No : ${company.mobileNo || "NA"}`;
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

        /* ===================== UPGRADE FLOW ===================== */

        /* NAVIGATE FROM "MY SUBSCRIPTIONS" TO "AVAILABLE PACKAGES" (UPGRADE FLOW) */
        onUpgradeSubscription: function (oEvent) {
            let oContext = oEvent.getSource().getBindingContext("CustomerSubscriptionModel");
            this._oSubscriptionToUpgrade = oContext.getObject(); // holds SubscriptionID, PackageID, Amount, EndDate etc.

            this.getOwnerComponent().getRouter().navTo("RouteSubscription", {
                sPath: "ApplySubscription",
                from:"UpgardeSubscription"
            });
        },

        /* SHOW CALCULATION BREAKDOWN BEFORE CHARGING */
      

_confirmUpgrade: async function (oPackage, sButtonId) {
    this._showBusy();

    try {
        var sUserID = this.LoginModel.getProperty("/UserID");

        var oData = await this.ajaxReadWithJQuery("Subscription", {
            UserID: sUserID
        });

        var aSubscriptions = oData?.data || [];
        var iTotalFreeTrialDaysUsed = 0;

        aSubscriptions.forEach(function (oSub) {
            if (Number(oSub.Amount) !== 0) {
                return;
            }

            if (!oSub.StartDate || !oSub.EndDate) {
                return;
            }

            // Convert ISO dates to local dates (IST)
            var oStartDate = new Date(oSub.StartDate);
            var oEndDate = new Date(oSub.EndDate);
            var oToday = new Date();

            // Get UTC timestamp using local calendar date
            var fnGetUTCDate = function (oDate) {
                return Date.UTC(
                    oDate.getFullYear(),
                    oDate.getMonth(),
                    oDate.getDate()
                );
            };

            var iStart = fnGetUTCDate(oStartDate);
            var iEnd = fnGetUTCDate(oEndDate);
            var iToday = fnGetUTCDate(oToday);

            // Calculate elapsed trial days
            var iUsedDays = Math.max(
                0,
                Math.floor(
                    (Math.min(iToday, iEnd) - iStart) / 86400000
                )
            );

            iTotalFreeTrialDaysUsed += iUsedDays;
        });

        var iPackageTrialDays = Number(oPackage.FreeTrialDays) || 0;

        var bTrialConfigured =
            (
                Number(oPackage.IsFreeTrialAvailable) === 1 ||
                oPackage.IsFreeTrialAvailable === true
            ) && iPackageTrialDays > 0;

        var iRemainingTrialDays = bTrialConfigured
            ? Math.max(0, iPackageTrialDays - iTotalFreeTrialDaysUsed)
            : 0;

        var oUpgrade = this.getView()
            .getModel("upgradeModel")
            .getData();
        var oCompanyData = this.getView().getModel("CompanyDetailsModel").getData();

        var fBasePrice = Number(oPackage.FinalPrice) || 0;
        var fGSTAmount = Number((fBasePrice * oCompanyData[0].GSTPercentage / 100).toFixed(2));
        var fNewPrice = Number((fBasePrice + fGSTAmount).toFixed(2));
        this.UnusedValue = Number(oUpgrade.UnusedValue) || 0;

        var fAmountPayable = Math.max(
            0,
            Math.round(
                (fNewPrice - (Number(oUpgrade.UnusedValue) || 0)) * 100
            ) / 100
        );
        if (fAmountPayable <= 0) {
            var finalamount = Number(oUpgrade.UnusedValue)

        } else {
            var finalamount = fNewPrice
        }
        var fOldPrice = Number(oUpgrade.fOAmount) || 0;
        this.OldAmount = Number(oUpgrade.OldAmount) || 0;
        var RemainingDays = Number(oUpgrade.RemainingDays) || 0;

        var DurationDays = Number(oUpgrade.DurationDays) || 0;

        var UsedDys= DurationDays - RemainingDays

        // UI-ONLY: DETERMINE UPGRADE / DOWNGRADE FROM THE CURRENT PLAN (PRIORITY)
        var bIsDowngrade = this._isDowngradePackage(oPackage, oUpgrade, fNewPrice, fOldPrice);
        this._bIsDowngradeDisplay = bIsDowngrade;

        // BACKEND STATUS: KEEP ORIGINAL PRICE-BASED DERIVATION
        if (fNewPrice > fOldPrice) {
            this.status = "Upgraded";
            this.fOldPrice = fOldPrice;
        } else if (fNewPrice < fOldPrice) {
            this.status = "Downgraded";
            this.fOldPrice = fOldPrice;
        }

        var sPlanActionText = bIsDowngrade ? "downgraded" : "upgraded";
        var sPlanBadgeText = bIsDowngrade ? "Paid Downgrade" : "Paid Upgrade";
      


        fAmountPayable = Number(fAmountPayable).toFixed(2);
        var fDiscountAmount = Number(oPackage.OriginalPrice - oPackage.FinalPrice) || 0;

        var fnFormatDate = function (oDate) {
            var y = oDate.getFullYear();
            var m = String(oDate.getMonth() + 1).padStart(2, "0");
            var d = String(oDate.getDate()).padStart(2, "0");
            return d + "-" + m + "-" + y;
        };

        var bIsFreeTrial = iRemainingTrialDays > 0 && sButtonId === "idFreeTrialBtn";
        var sStartDateFormatted = "";
        var sEndDateFormatted = "";

        if (bIsFreeTrial) {
            var oTrialStartDate = new Date();
            oTrialStartDate.setHours(0, 0, 0, 0);

            var oTrialEndDate = new Date(oTrialStartDate);
            oTrialEndDate.setDate(
                oTrialEndDate.getDate() + iRemainingTrialDays - 1
            );

            sStartDateFormatted = fnFormatDate(oTrialStartDate);
            sEndDateFormatted = fnFormatDate(oTrialEndDate);
        }

        var oDialogModel = new sap.ui.model.json.JSONModel({
            isFreeTrial: bIsFreeTrial,
            currentPlan: oUpgrade.OldPackageName || "",
            packageName: oPackage.PackageName || "",
            usedTrialDays: iTotalFreeTrialDaysUsed + " Days",
            availableTrialDays: iRemainingTrialDays + " Days",
            trialBadgeText: iRemainingTrialDays + "-Day Free Trial",
            startDate: sStartDateFormatted,
            endDate: sEndDateFormatted,
            unusedCredit: (Number(oUpgrade.UnusedValue) || 0).toFixed(2) + " INR",
            PackagePrice:fNewPrice.toFixed(2) + " INR",
            amountPayable: fAmountPayable + " INR",
            confirmText: bIsFreeTrial ? "Start Free Trial" : fAmountPayable==="0.00" ? "Confirm": "Confirm & Pay",
            UsedDys:UsedDys

        });

        this._hideBusy();

        if (this._oUpgradeConfirmDialog) {
            this._oUpgradeConfirmDialog.destroy();
            this._oUpgradeConfirmDialog = null;
        }

        var aContent = [
            new sap.m.Title({
                text: "{/packageName}",
                level: sap.ui.core.TitleLevel.H2
            }).addStyleClass("trialPackageTitle"),

               new sap.m.HBox().addStyleClass("trialDivider"),

            new sap.m.HBox({
                justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                items: [
                    new sap.m.Text({ text: "Current Plan" }).addStyleClass("subDetailLabel"),
                    new sap.m.Text({ text: "{/currentPlan}" }).addStyleClass("subDetailValue1")
                ]
            }).addStyleClass("sapUiTinyMarginBottom"),

          

            
        ];

        if (bIsFreeTrial) {
            aContent.push(
                           new sap.m.HBox({
                justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                items: [
                    new sap.m.Text({ text: "Previously Used Free Trial" }).addStyleClass("subDetailLabel"),
                    new sap.m.Text({ text: "{/usedTrialDays}" }).addStyleClass("subDetailValue1")
                ]
            }).addStyleClass("sapUiTinyMarginBottom"),
                new sap.m.HBox({
                    justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                    items: [
                        new sap.m.Text({ text: "Available Free Trial" }).addStyleClass("subDetailLabel"),
                        new sap.m.Text({ text: "{/availableTrialDays}" }).addStyleClass("subDetailValue1")
                    ]
                }).addStyleClass("sapUiTinyMarginBottom"),

                 new sap.m.HBox().addStyleClass("trialDivider"),


                new sap.m.HBox({
                    renderType: sap.m.FlexRendertype.Div,
                    items: [
                        new sap.m.Title({
                            text: "Free Trial Period",
                            level: sap.ui.core.TitleLevel.H5
                        }).addStyleClass("sapUiTinyMarginBottom trialSectionTitle")
                    ]
                }).addStyleClass("subDetailDividerTop sapUiTinyMarginTop"),

                new sap.m.HBox({
                    justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                    items: [
                        new sap.m.Text({ text: "Trial Start Date" }).addStyleClass("subDetailLabel"),
                        new sap.m.Text({ text: "{/startDate}" }).addStyleClass("subDetailValue1")
                    ]
                }).addStyleClass("sapUiTinyMarginBottom"),

                new sap.m.HBox({
                    justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                    items: [
                        new sap.m.Text({ text: "Trial End Date" }).addStyleClass("subDetailLabel"),
                        new sap.m.Text({ text: "{/endDate}" }).addStyleClass("subDetailValue1")
                    ]
                }).addStyleClass("sapUiTinyMarginBottom"),

                new sap.m.HBox({
                    justifyContent: sap.m.FlexJustifyContent.Center,
                    items: [
                        new sap.m.ObjectStatus({
                            text: "{/trialBadgeText}",
                            state: sap.ui.core.ValueState.Success
                        }).addStyleClass("trialBadgeGreen")
                    ]
                }).addStyleClass("sapUiTinyMarginTop")
            );
        } else {
            aContent.push(
               new sap.m.HBox({
                justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                items: [
                    new sap.m.Text({ text: "Previously Used Days" }).addStyleClass("subDetailLabel"),
                    new sap.m.Text({ text: "{/UsedDys} Days" }).addStyleClass("subDetailValue1")
                ]
            }).addStyleClass("sapUiTinyMarginBottom"),
                new sap.m.HBox({
                    justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                    items: [
                        new sap.m.Text({ text: "Package Price" }).addStyleClass("subDetailLabel"),
                        new sap.m.Text({ text: "{/PackagePrice}" }).addStyleClass("subDetailValue1")
                    ]
                }).addStyleClass(""),

                new sap.m.HBox({
                    justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                    items: [
                        new sap.m.Text({ text: "Balance Amount (Unused Credit)" }).addStyleClass("subDetailLabel"),
                        new sap.m.Text({ text: "{/unusedCredit}" }).addStyleClass("subDetailValue1")
                    ]
                }).addStyleClass("sapUiTinyMarginTop"),

                new sap.m.HBox({
                    justifyContent: sap.m.FlexJustifyContent.SpaceBetween,
                    items: [
                        new sap.m.Text({ text: fAmountPayable==="0.00" ?"Amount Payable (Non-Refundable)" : "Amount Payable" }).addStyleClass("subDetailLabel"),
                        new sap.m.Text({ text: "{/amountPayable}" }).addStyleClass("subDetailValue1")
                    ]
                }).addStyleClass("subDetailDividerTop sapUiTinyMarginTop"),
             new sap.m.MessageStrip({
    text: "Your " + sPlanActionText + " subscription will be valid for the next "
        + oPackage.DurationDays + " days.",
    type: sap.ui.core.MessageType.Information,
    showIcon: true,
    showCloseButton: false
}).addStyleClass("sapUiSmallMarginTop")
            );
        }

        var oCustomHeader = new sap.m.Bar({
            contentLeft: [
                new sap.m.Title({
                    text: "Subscription Details"
                }).addStyleClass("subTealHeaderTitle")
            ],
            contentRight: [
                new sap.m.ObjectStatus({
                    text: bIsFreeTrial ? "Trial Available" : sPlanBadgeText,
                    state: bIsFreeTrial ? sap.ui.core.ValueState.Success : sap.ui.core.ValueState.Success
                }).addStyleClass("trialBadgeGreen1")
            ]
        }).addStyleClass("subTealHeader");

        this._oUpgradeConfirmDialog = new sap.m.Dialog({
            contentWidth: "480px",
            showHeader: true,
            customHeader: oCustomHeader,
            content: [
                new sap.m.VBox({
                    items: aContent
                }).addStyleClass("sapUiTinyMarginTop sapUiTinyMarginBottom sapUiMediumMarginBegin sapUiMediumMarginEnd")
            ],
            beginButton: new sap.m.Button({
                text: "{/confirmText}",
                press: function () {
                    this._oUpgradeConfirmDialog.close();
                    if (bIsFreeTrial) {
                        this.onUpgradePayNow(
                            oPackage,
                            0,
                            0,
                            0,
                            0,
                            iRemainingTrialDays
                        );
                    } else {
                        this.onUpgradePayNow(
                            oPackage,
                            fNewPrice,
                            fAmountPayable,
                            fDiscountAmount,
                            finalamount,
                            0
                        );
                    }
                }.bind(this)
            }),
            endButton: new sap.m.Button({
                text: "Cancel",
                press: function () {
                    this._oUpgradeConfirmDialog.close();
                }.bind(this)
            }),
            afterClose: function () {
                if (this._oUpgradeConfirmDialog) {
                    this._oUpgradeConfirmDialog.destroy();
                    this._oUpgradeConfirmDialog = null;
                }
            }.bind(this)
        }).addStyleClass("myUnifiedBtn subDetailsDialog");

        this._oUpgradeConfirmDialog.setModel(oDialogModel);
        this.getView().addDependent(this._oUpgradeConfirmDialog);
        this._oUpgradeConfirmDialog.open();

    } catch (error) {
        console.error("Upgrade Confirmation Error:", error);
        MessageToast.show("Unable to calculate free trial details");
    } finally {
        this._hideBusy();
    }
},


        /* UPGRADE: CALCULATE PAYABLE AMOUNT, CHARGE (IF ANY), THEN UPDATE THE EXISTING ROW */
      
onUpgradePayNow: async function (oPackage,fNewPrice, fAmountPayable,fDiscountAmount,finalamount,iTrialDays) {
    this._showBusy();

    try {
        let oUpgrade = this.getView().getModel("upgradeModel").getData();

        // Use remaining free-trial days if provided
        let iRemainingTrialDays = Number(iTrialDays) || 0;

        // Fallback to package's available trial days

        let bIsFreeTrial = iRemainingTrialDays > 0;

        // Trial duration or normal package duration
        let iDurationDays = bIsFreeTrial
            ? iRemainingTrialDays
            : Number(oPackage.DurationDays);

        // Calculate dates using local date to avoid timezone issues
        let oStartDate = new Date();
        oStartDate.setHours(0, 0, 0, 0);

        let oEndDate = new Date(oStartDate);
        oEndDate.setDate((oEndDate.getDate() + iDurationDays) - 1);

        let fnFormatDate = function (oDate) {
            let iYear = oDate.getFullYear();
            let iMonth = String(oDate.getMonth() + 1).padStart(2, "0");
            let iDay = String(oDate.getDate()).padStart(2, "0");

            return `${iYear}-${iMonth}-${iDay}`;
        };

        this.upgradePayload = {
            SubscriptionID: oUpgrade.SubscriptionID,
            PackageName: oPackage.PackageName,
            PackageID: oPackage.PackageID,
            StartDate: fnFormatDate(oStartDate),
            EndDate: fnFormatDate(oEndDate),
            Amount: bIsFreeTrial ? 0 : fAmountPayable,
            DiscountAmount: fDiscountAmount,
            IsTrial: bIsFreeTrial ? 1 : 0,
            FinalAmount:finalamount,
            SubscriptionStatus: fAmountPayable > 0 ? "Pending" : "Active",
            PaymentStatus: fAmountPayable > 0 ? "Success" : "Pending",
            RemainingTrialDays:iRemainingTrialDays,
            fNewPrice:fNewPrice
        };

        this._hideBusy();

        // FREE TRIAL OR UPGRADE FULLY COVERED BY EXISTING CREDIT
        if (fAmountPayable <= 0) {

            await this._finalizeUpgrade(this.upgradePayload, null);
            this._hideBusy();

          sap.m.MessageBox.success(
    bIsFreeTrial
        ? `Your ${iRemainingTrialDays}-days free trial for ${oPackage.PackageName} has been activated successfully!`
        : "Subscription " + (this._bIsDowngradeDisplay ? "downgraded" : "upgraded") + " successfully using your existing credits",
    {
        title: "Success",
        actions: [sap.m.MessageBox.Action.OK],
        styleClass: "myUnifiedBtn",
        onClose: function () {
            this.getOwnerComponent().getRouter().navTo("TilePage");
        }.bind(this)
    }
);

             this._oSubscriptionToUpgrade = null;



            return;
        }

        // PAID UPGRADE
        const orderResult = await this.ajaxCreateWithJQuery(
            "create-order",
            { amount: fAmountPayable }
        );

        if (orderResult.success) {
            this.openUpgradeRazorpay(orderResult.data);
        }

    } catch (error) {
        this._hideBusy();
        console.error("Upgrade error:", error);
        MessageToast.show("Something went wrong during upgrade");
    }
},


        /* RAZORPAY FOR UPGRADE PAYMENTS — ON SUCCESS, UPDATE INSTEAD OF CREATE */
    openUpgradeRazorpay: function (order) {
    const that = this;

    const options = {
        key: "rzp_test_U7VUrMaqvbyU5D",
        amount: order.amount,
        currency: order.currency,
        name: "StayVriksha",
        description: "Subscription " + (this._bIsDowngradeDisplay ? "Downgrade" : "Upgrade"),
        order_id: order.id,

        handler: async function (response) {
            try {
                that._showBusy();

                const verifyResult = await that.ajaxCreateWithJQuery(
                    "verify-payment",
                    response
                );

                if (verifyResult.success) {
                    await that._finalizeUpgrade(
                        that.upgradePayload,
                        response
                    );

                    MessageToast.show(
                        that._bIsDowngradeDisplay
                            ? "Subscription Downgraded Successfully"
                            : "Subscription Upgraded Successfully"
                    );

                    that._oSubscriptionToUpgrade = null;

                    setTimeout(function () {
                  that.getOwnerComponent().getRouter().navTo("TilePage");
                   }, 1000);


                } else {
                    MessageToast.show("Payment Verification Failed");
                }

            } catch (error) {
                console.error("Upgrade Error:", error);
                MessageToast.show("Upgrade Failed");

            } finally {
                that._hideBusy();
            }
        },

        modal: {
            ondismiss: function () {
                that._hideBusy();
                MessageToast.show("Payment Cancelled");
            }
        },

        theme: {
            color: "#673ab7"
        }
    };

    const rzp = new Razorpay(options);
    rzp.open();
},

        /* UPDATE THE EXISTING SUBSCRIPTION ROW (NOT A NEW ONE) + LOG PAYMENT */
     
_finalizeUpgrade: async function (oPayload, oPaymentResponse) {
    try {
        var that = this;

        var oCompanyData = this.getView()
            .getModel("CompanyDetailsModel")
            .getData();

        var mobileNo = oCompanyData[0]?.mobileNo || "";

        // Update Subscription
        // here Amount if downgrade time add that package price not 0
        var oBody = {
            data: {
                PackageID: oPayload.PackageID,
                oldPackageName:this.PackageName,
                UDstatus:this.status,
                SubscriptionID:oPayload.SubscriptionID,
                PackageName: oPayload.PackageName,
                StartDate: oPayload.StartDate,
                EndDate: oPayload.EndDate,
                Amount: this.status==="Downgraded" || Number(oPayload.Amount)===0? oPayload.fNewPrice : oPayload.Amount,
                SubscriptionStatus: "Active",
                PaymentStatus: oPayload.PaymentStatus,
                IsTrial: oPayload.IsTrial,
                UserID: this.LoginModel.getProperty("/Role") === "Admin"
                    ? this.LoginModel.getProperty("/UserID")
                    : this.LoginModel.getProperty("/Type"),
                UserName: this.LoginModel.getProperty("/UserName") || "",
                EmailID: this.LoginModel.getProperty("/EmailID") || "",
                LoginRole: this.selectedPackage.PreferredPackage || "",
                FinalAmount: Number(oPayload.Amount)===0 ? this.OldAmount : oPayload.FinalAmount,
                Update: true,
                mobileNo: mobileNo,
                TrialDays: `${oPayload.RemainingTrialDays} Days`
            },
            filters: {
                SubscriptionID: oPayload.SubscriptionID
            }
        };

        await this.ajaxUpdateWithJQuery("Subscription", oBody);

        // Payment and Invoice Creation
        if (oPaymentResponse) {

            var oPaymentPayload = {
                data: {
                    SubscriptionID: oPayload.SubscriptionID,
                    TransactionID: oPaymentResponse.razorpay_payment_id,
                    oldPackageName:this.PackageName,
                    Amount: oPayload.Amount,
                    PaymentMethod: "UPI",
                    PaymentGateway: "Razorpay",
                    PaymentStatus: "Success",
                    PaymentDate: new Date(),
                    GatewayResponse: JSON.stringify(oPaymentResponse),
                    LoginRole: this.selectedPackage.PreferredPackage || "",
                    UserID: this.LoginModel.getProperty("/UserID") || "",
                    UserName: this.LoginModel.getProperty("/UserName") || "",
                    StartDate: oPayload.StartDate,
                    EndDate: oPayload.EndDate,
                    PackageName: this.selectedPackage.PackageName || "",
                    SubscriptionStatus: "Active",
                    EmailID: this.LoginModel.getProperty("/EmailID") || "",
                    TotalAmount:oPayload.Amount,
                    Update: true
                }
            };

            // Generate Payment PDF
            var pdfBase64 = await this.CID_onPressGeneratePdf(oPaymentPayload);

            oPaymentPayload.data.pdfAttachment = {
                fileName: this._getSubscriptionPdfFileName(this.Res_no),
                mimeType: "application/pdf",
                content: pdfBase64
            };

            oPaymentPayload.data.InvNo = this.Res_no;

            // Create Payment Record
            await this.ajaxCreateWithJQuery(
                "SubscriptionPayment",
                oPaymentPayload
            );

            // GST Calculation
            var fPackagePrice = Number(this.selectedPackage.Price) || 0;
            var fDiscount = Number(oPayload.DiscountAmount) || 0;
            var fGSTPercentage = Number(oCompanyData[0]?.GSTPercentage) || 0;

            var fSubTotal = fPackagePrice - fDiscount;
            var fGSTAmount = fSubTotal * (fGSTPercentage / 100);

            var bIsIGST = this.selectedPackage.GSTType === "IGST";

            var fCGST = bIsIGST ? 0 : fGSTAmount / 2;
            var fSGST = bIsIGST ? 0 : fGSTAmount / 2;
            var fIGST = bIsIGST ? fGSTAmount : 0;

            // Invoice Payload
            var InvoicePayload = {
                InvoiceHeader: {
                    InvoiceNo: this.Res_no,
                    SubscriptionID: oPayload.SubscriptionID,
                    InvoiceDate: new Date().toISOString().split("T")[0],
                    UserID: this.LoginModel.getProperty("/UserID") || "",
                    SubTotal: fSubTotal,
                    CGST: fCGST,
                    SGST: fSGST,
                    IGST: fIGST,
                    GSTPercentage: fGSTPercentage,
                    GrandTotal: Number(oPayload.Amount) || 0,
                    Status: "Payment Received",
                    CreatedAt: new Date(),
                    PreviousAmount:oPayload.FinalAmount - oPayload.Amount,
                    RecievedAmount: (oPayload.FinalAmount - oPayload.Amount) + Number(oPayload.Amount || 0),
                },

                InvoiceItems: [
                    {
                        Particulars: this.selectedPackage.PackageName + " - StayVriksha Package",
                        SAC: "996322",
                        GSTApplicable: "Yes",
                        Unit: "Fix",
                        StartDate: oPayload.StartDate,
                        EndDate: oPayload.EndDate,
                        GrossPrice: fPackagePrice,
                        Duration: this.selectedPackage.Duration,
                        Discount: fDiscount,
                        Total: fSubTotal
                    }
                ]
            };

            // Create Subscription Invoice
            this.ajaxCreateWithJQuery(
                "SubscriptionInvoice",
                InvoicePayload
            );
        }

        sap.m.MessageToast.show("Subscription updated successfully.");

    } catch (error) {
        console.error("Error while finalizing subscription upgrade:", error);

        sap.m.MessageBox.error(
            error?.message || "Something went wrong while updating the subscription."
        );
    }
},


        /* ===================== ADD PACKAGE (ADMIN) ===================== */

        ClearModel: function () {
            var oCreateModel = new JSONModel({ PackageName: "", Description: "", Price: "", DurationDays: "", Features: "", IsActive: true, RoleName: "" });
            this.getView().setModel(oCreateModel, "createPackageModel");
        },

        onAddPackage: async function () {
            this.ClearModel();
            if (!this.oPackageDialog) {
                this.oPackageDialog = await Fragment.load({
                    id: this.getView().getId(),
                    name: "sap.ui.com.project1.fragment.AddPackage",
                    controller: this
                });
                this.getView().addDependent(this.oPackageDialog);
            }
            this.oPackageDialog.open();
        },

        ClearModel: function () {
            var oCreateModel = new JSONModel({
                PackageName: "",
                Description: "",
                Price: "",
                DurationDays: "",
                Features: "",
                IsActive: true,
                RoleName: "",
                IsFreeTrialAvailable: false,
                FreeTrialDays: "",
                DiscountType: "None",
                DiscountValue: "",
                DiscountValidFrom: null,
                DiscountValidTo: null
            });

            this.getView().setModel(oCreateModel, "createPackageModel");
        },

        onCreatePackage:async function () {
            var oView = this.getView();
            var oModel = oView.getModel("createPackageModel");
            var oData = oModel.getData() || {};

            // Use Fragment.byId if IDs were prefixed by view ID, fallback to this.byId
            var fnGetControl = function (sId) {
                return sap.ui.core.Fragment.byId(oView.getId(), sId) || this.byId(sId);
            }.bind(this);

            var oPackageName = fnGetControl("idPackageName");
            var oDescription = fnGetControl("idDescription");
            var oPrice = fnGetControl("idPrice");
            var oDurationDays = fnGetControl("idDurationDays");
            var oFeatures = fnGetControl("idFeatures");
            var oRoleName = fnGetControl("idRoleName");
            var oFreeTrialDays = fnGetControl("idFreeTrialDays");
            var oDiscountValue = fnGetControl("idDiscountValue");
            var oDiscountValidFrom = fnGetControl("idDiscountValidFrom");
            var oDiscountValidTo = fnGetControl("idDiscountValidTo");

            var aControls = [
                oPackageName, oDescription, oPrice, oDurationDays, oFeatures,
                oRoleName, oFreeTrialDays, oDiscountValue, oDiscountValidFrom, oDiscountValidTo
            ];

            // Reset previous validation states safely
            aControls.forEach(function (oCtrl) {
                if (oCtrl && typeof oCtrl.setValueState === "function") {
                    oCtrl.setValueState("None");
                    oCtrl.setValueStateText("");
                }
            });

            var bValid = true;

            // 1. Package Name
            if (!oData.PackageName || !oData.PackageName.trim()) {
                if (oPackageName) {
                    oPackageName.setValueState("Error");
                    oPackageName.setValueStateText("Package Name is required");
                }
                bValid = false;
            }

            // 2. Description
            if (!oData.Description || !oData.Description.trim()) {
                if (oDescription) {
                    oDescription.setValueState("Error");
                    oDescription.setValueStateText("Description is required");
                }
                bValid = false;
            }

            // 3. Price
            if (oData.Price === "" || oData.Price === null || oData.Price === undefined) {
                if (oPrice) {
                    oPrice.setValueState("Error");
                    oPrice.setValueStateText("Price is required");
                }
                bValid = false;
            } else if (isNaN(oData.Price) || Number(oData.Price) <= 0) {
                if (oPrice) {
                    oPrice.setValueState("Error");
                    oPrice.setValueStateText("Price must be a positive number");
                }
                bValid = false;
            }

            // 4. Duration Days
            if (oData.DurationDays === "" || oData.DurationDays === null || oData.DurationDays === undefined) {
                if (oDurationDays) {
                    oDurationDays.setValueState("Error");
                    oDurationDays.setValueStateText("Duration Days is required");
                }
                bValid = false;
            } else if (isNaN(oData.DurationDays) || Number(oData.DurationDays) <= 0 || !Number.isInteger(Number(oData.DurationDays))) {
                if (oDurationDays) {
                    oDurationDays.setValueState("Error");
                    oDurationDays.setValueStateText("Duration Days must be a positive whole number");
                }
                bValid = false;
            }

            // 5. Features
            if (!oData.Features || !oData.Features.trim()) {
                if (oFeatures) {
                    oFeatures.setValueState("Error");
                    oFeatures.setValueStateText("At least one Feature is required");
                }
                bValid = false;
            }

            // 6. Role Name
            if (!oData.RoleName || !oData.RoleName.trim()) {
                if (oRoleName) {
                    oRoleName.setValueState("Error");
                    oRoleName.setValueStateText("Role Name is required");
                }
                bValid = false;
            }

            // 7. Free Trial Validation
            if (oData.IsFreeTrialAvailable) {
                if (oData.FreeTrialDays === "" || oData.FreeTrialDays === null || oData.FreeTrialDays === undefined) {
                    if (oFreeTrialDays) {
                        oFreeTrialDays.setValueState("Error");
                        oFreeTrialDays.setValueStateText("Free Trial Days is required when trial is enabled");
                    }
                    bValid = false;
                } else if (isNaN(oData.FreeTrialDays) || Number(oData.FreeTrialDays) <= 0 || !Number.isInteger(Number(oData.FreeTrialDays))) {
                    if (oFreeTrialDays) {
                        oFreeTrialDays.setValueState("Error");
                        oFreeTrialDays.setValueStateText("Free Trial Days must be a positive whole number");
                    }
                    bValid = false;
                }
            }

            // 8. Discount Validation
            if (oData.DiscountType && oData.DiscountType !== "None") {
                // Discount Value
                if (oData.DiscountValue === "" || oData.DiscountValue === null || oData.DiscountValue === undefined || Number(oData.DiscountValue) <= 0) {
                    if (oDiscountValue) {
                        oDiscountValue.setValueState("Error");
                        oDiscountValue.setValueStateText("Discount Value must be a positive number");
                    }
                    bValid = false;
                } else if (oData.DiscountType === "Percentage" && Number(oData.DiscountValue) > 100) {
                    if (oDiscountValue) {
                        oDiscountValue.setValueState("Error");
                        oDiscountValue.setValueStateText("Percentage discount cannot exceed 100");
                    }
                    bValid = false;
                } else if (oData.DiscountType === "Flat" && Number(oData.DiscountValue) >= Number(oData.Price)) {
                    if (oDiscountValue) {
                        oDiscountValue.setValueState("Error");
                        oDiscountValue.setValueStateText("Flat discount cannot be greater than or equal to Price");
                    }
                    bValid = false;
                }

                // Discount Valid From (Required check added)
                if (!oData.DiscountValidFrom) {
                    if (oDiscountValidFrom) {
                        oDiscountValidFrom.setValueState("Error");
                        oDiscountValidFrom.setValueStateText("Valid From date is required");
                    }
                    bValid = false;
                }

                // Discount Valid To (Required check added)
                if (!oData.DiscountValidTo) {
                    if (oDiscountValidTo) {
                        oDiscountValidTo.setValueState("Error");
                        oDiscountValidTo.setValueStateText("Valid To date is required");
                    }
                    bValid = false;
                }

                // Date Range Validation
                if (oData.DiscountValidFrom && oData.DiscountValidTo) {
                    var oFrom = new Date(oData.DiscountValidFrom);
                    var oTo = new Date(oData.DiscountValidTo);

                    if (isNaN(oFrom.getTime())) {
                        if (oDiscountValidFrom) {
                            oDiscountValidFrom.setValueState("Error");
                            oDiscountValidFrom.setValueStateText("Invalid From Date format");
                        }
                        bValid = false;
                    }

                    if (isNaN(oTo.getTime())) {
                        if (oDiscountValidTo) {
                            oDiscountValidTo.setValueState("Error");
                            oDiscountValidTo.setValueStateText("Invalid To Date format");
                        }
                        bValid = false;
                    }

                    if (!isNaN(oFrom.getTime()) && !isNaN(oTo.getTime()) && oTo < oFrom) {
                        if (oDiscountValidTo) {
                            oDiscountValidTo.setValueState("Error");
                            oDiscountValidTo.setValueStateText("Valid To date cannot be before Valid From date");
                        }
                        bValid = false;
                    }
                }
            }

            if (!bValid) {
                sap.m.MessageToast.show("Please fix the errors before submitting.");
                return;
            }

            // ===== BUILD PAYLOAD MATCHING TABLE STRUCTURE =====
            var oPayload = {
                data:{
                PackageName: oData.PackageName.trim(),
                Description: oData.Description.trim(),
                Price: Number(oData.Price),
                DurationDays: Number(oData.DurationDays),
                Features: oData.Features.trim(),
                IsActive: oData.IsActive ? 1 : 0,
                IsFreeTrialAvailable: oData.IsFreeTrialAvailable ? 1 : 0,
                FreeTrialDays: oData.IsFreeTrialAvailable ? Number(oData.FreeTrialDays) : 0,
                DiscountType: oData.DiscountType || "None",
                DiscountValue: (oData.DiscountType && oData.DiscountType !== "None") ? Number(oData.DiscountValue) : 0,
                DiscountValidFrom: (oData.DiscountType && oData.DiscountType !== "None" && oData.DiscountValidFrom)
                    ? this._formatDateForDb(oData.DiscountValidFrom) : null,
                DiscountValidTo: (oData.DiscountType && oData.DiscountType !== "None" && oData.DiscountValidTo)
                    ? this._formatDateForDb(oData.DiscountValidTo) : null,
                CreatedBy: "Admin",
                RoleName: oData.RoleName.trim()
                }
            };

            if (typeof this.getBusyDialog === "function") {
                this.getBusyDialog();
            }
          try {
    await this.ajaxCreateWithJQuery("Package", oPayload);

    sap.m.MessageToast.show("Package Created Successfully");

    if (this.oPackageDialog) {
        this.oPackageDialog.close();
    }

    if (typeof this.SubscriptionReadCall === "function") {
        this.SubscriptionReadCall();
    }

    if (typeof this.ClearModel === "function") {
        this.ClearModel();
    }

} catch (error) {

    sap.m.MessageToast.show("Failed to Create Package");
    console.error("Package Creation Error:", error);

} finally {

    if (typeof this.closeBusyDialog === "function") {
        this.closeBusyDialog();
    }
}
        },
        /* FORMAT A JS Date OR DatePicker STRING TO 'YYYY-MM-DD' FOR THE DB */
        _formatDateForDb: function (vDate) {
            if (!vDate) return null;
            var oDate = (vDate instanceof Date) ? vDate : new Date(vDate);
            if (isNaN(oDate.getTime())) return null;
            return oDate.toISOString().split("T")[0];
        },

        //    NAVIGATION
        onNavBack: function () { 
            this.getOwnerComponent().getRouter().navTo("TilePage");
        },

        onSubscriptionHistory: function () {
            this.getOwnerComponent().setModel(new JSONModel({
                sPath: this.sPath,
                from: this.from
            }), "SubscriptionHistoryReturnModel");
            this.getOwnerComponent().getRouter().navTo("RouteSubscriptionHistoryDetails");
        },

        onHome: function () {
            this.CommonLogoutFunction();
        },

        onClosePackageDialog: function (oEvent) {
            this.oPackageDialog.close();
        },

        onPackageNameInputLiveChange: function (oEvent) {
            utils._LCvalidateMandatoryField(oEvent);
        },

        /* ===================== COMPARE FEATURE ===================== */

        /* TOGGLE ADD/REMOVE PACKAGE TO COMPARE LIST */
  onAddToCompare: function (oEvent) {

    let oContext = oEvent.getSource().getBindingContext("packageModel");

    if (!oContext) {
        return;
    }

    let oPackage = oContext.getObject();

    let sTier = this._normalizePackageTier(oPackage.PreferredPackage);

    let oCompareModel = this.getView().getModel("compareModel");

    let aItems = oCompareModel.getProperty("/items") || [];

    // Find package
    let iIndex = aItems.findIndex(function (o) {
        return String(o.PackageID) === String(oPackage.PackageID);
    });

    if (iIndex > -1) {

        // Remove package
        aItems.splice(iIndex, 1);

    } else {

        // Add package dynamically
        aItems.push({
            PackageID: oPackage.PackageID,
            PackageName: oPackage.PackageName,
            Tier: sTier
        });
    }

    // Recalculate selected tiers
    let oSelectedTiers = {};

    aItems.forEach(function (oItem) {
        oSelectedTiers[oItem.Tier] = true;
    });

    // Update model
    oCompareModel.setProperty("/items", aItems);
    oCompareModel.setProperty("/count", aItems.length);
    oCompareModel.setProperty("/selectedTiers", oSelectedTiers);

    oCompareModel.refresh(true);
},

        /* FORMATTER: button label reflects whether this package is already in the compare list */
        getPackageActionLabel: function (
            sPackageID,
            vPackagePriority,
            sOldPackageID,
            vOldPackagePriority,
            bIsUpgradeMode,
            bIsSubscribedActive
        ) {
            if (!bIsUpgradeMode) {
                return bIsSubscribedActive ? "Current Plan" : "Subscribe";
            }

            if (String(sPackageID) === String(sOldPackageID)) {
                return "Current Plan";
            }

            var iPackagePriority = getPackagePriority(vPackagePriority);
            var iOldPackagePriority = getPackagePriority(vOldPackagePriority);

            if (
                iPackagePriority !== null &&
                iOldPackagePriority !== null &&
                iPackagePriority < iOldPackagePriority
            ) {
                return "Downgrade Plan";
            }

            return "Upgrade Plan";
        },

        /* UI-ONLY: DETERMINE WHETHER THE SELECTED PACKAGE IS A DOWNGRADE FROM THE CURRENT PLAN */
        _isDowngradePackage: function (oPackage, oUpgrade, fNewPrice, fOldPrice) {
            if (oPackage && oUpgrade &&
                String(oPackage.PackageID) === String(oUpgrade.OldPackageID)) {
                return false;
            }

            var iPackagePriority = getPackagePriority(oPackage && oPackage.PackagePriority);
            var iOldPackagePriority = getPackagePriority(oUpgrade && oUpgrade.OldPackagePriority);

            if (iPackagePriority !== null && iOldPackagePriority !== null) {
                return iPackagePriority < iOldPackagePriority;
            }

            var iNewPrice = Number(fNewPrice) || 0;
            var iOldAmount = Number(fOldPrice) || 0;
            return iNewPrice < iOldAmount;
        },


        onCloseCompareDialog: function () {
            this.oCompareDialog.close();
        },

    

       

getCompareButtonText: function (sPackageID, aItems) {
    aItems = aItems || [];

    let bFound = aItems.some(function (o) {
        return o.PackageID === sPackageID;
    });

    return bFound ? "Remove Compare" : "Add to Compare";
},


onOpenCompareDialog: async function () {
    try {

        let oCompareModel = this.getView().getModel("compareModel");
        let aSelectedItems = oCompareModel.getProperty("/items") || [];

        let oPackageModel = this.getView().getModel("packageModel");
        let aAllPackages = oPackageModel.getData() || [];

        if (!aSelectedItems.length) {
            MessageToast.show("Please select at least one package to compare.");
            return;
        }

        // Fetch comparison features only once
        if (!this._aComparisonFeatures) {
        this._showBusy();

            const oData = await this.ajaxReadWithJQuery(
                "Package_Feature_Comparison"
            );

            this._aComparisonFeatures = oData?.data || [];
                    this._hideBusy();

        }

        this._aAllPackages = aAllPackages;

        // Prepare selected package details
        let aSelectedPackages = aSelectedItems.map(function (oSelected) {

            let oPkg = aAllPackages.find(function (o) {
                return o.PackageID === oSelected.PackageID;
            });

            return {
                PackageID: oSelected.PackageID,
                PackageName: oPkg?.PackageName || oSelected.PackageName,
                Tier: this._normalizePackageTier(
                    oPkg?.PreferredPackage || oSelected.PreferredPackage
                )
            };

        }.bind(this));

        // Prepare dynamic columns
        let aColumns = [
            {
                key: "Application",
                label: "Feature"
            }
        ];

        aSelectedPackages.forEach(function (oPkg, index) {
            aColumns.push({
                key: "Package" + (index + 1),
                label: oPkg.PackageName
            });
        });

        // Prepare dynamic rows
        let aRows = this._aComparisonFeatures.map(function (oFeature) {

            let oRow = {
                Application: oFeature.Application
            };

            aSelectedPackages.forEach(function (oPkg, index) {

                let bEnabled = Number(oFeature[oPkg.Tier]) === 1;

                oRow["Package" + (index + 1)] = {
                    src: bEnabled
                        ? "sap-icon://accept"
                        : "sap-icon://decline",

                    color: bEnabled ? "Positive" : "Negative"
                };

            });

            return oRow;
        });

        // Prepare all packages with checkbox status
        let aAllForDialog = aAllPackages.map(function (oPkg) {

            let bChecked = aSelectedItems.some(function (o) {
                return o.PackageID === oPkg.PackageID;
            });

            return {
                PackageID: oPkg.PackageID,
                PackageName: oPkg.PackageName,
                Tier: this._normalizePackageTier(oPkg.PreferredPackage),
                Checked: bChecked
            };

        }.bind(this));

        // Set model
        let oComparisonModel = new JSONModel({
            rows: aRows,
            columns: aColumns,
            allPackages: aAllForDialog
        });

        this.getView().setModel(
            oComparisonModel,
            "comparisonModel"
        );

        // Load fragment
        if (!this.oCompareDialog) {

            this.oCompareDialog = await Fragment.load({
                id: this.getView().getId(),
                name: "sap.ui.com.project1.fragment.CompareDialog",
                controller: this
            });

            this.getView().addDependent(this.oCompareDialog);
        }

        // Rebuild dynamic table
        this._buildComparisonTable();

        this.oCompareDialog.open();

    } catch (err) {

        MessageToast.show(
            err.message ||
            err.responseText ||
            "Failed to load comparison"
        );

    } finally {
        this._hideBusy();
    }
},

// Build dynamic columns and cells
_buildComparisonTable: function () {

    let oTable = this.byId("comparisonTable");

    if (!oTable) {
        return;
    }

    let oModel = this.getView().getModel("comparisonModel");

    let aColumns = oModel.getProperty("/columns") || [];
    let aRows = oModel.getProperty("/rows") || [];

    // Remove old columns
    oTable.removeAllColumns();

    // Create columns dynamically
    aColumns.forEach(function (oColumn) {

        oTable.addColumn(
            new sap.m.Column({
                hAlign: oColumn.key === "Application" ? "Left" : "Center",
                header: new sap.m.Text({
                    text: oColumn.label,
                    wrapping: true
                })
            })
        );

    });

    // Remove old items
    oTable.removeAllItems();

    // Create rows dynamically
    aRows.forEach(function (oRow) {

        let aCells = [];

        // Application name
        aCells.push(
            new sap.m.Text({
                text: oRow.Application
            })
        );

        // Package icons
        aColumns.slice(1).forEach(function (oColumn) {

            let oIconData = oRow[oColumn.key];

            aCells.push(
                new sap.ui.core.Icon({
                    src: oIconData?.src || "sap-icon://decline",
                    color: oIconData?.color || "Negative",
                    size: "1.2rem",
                    decorative: false,
                    tooltip: oIconData?.src === "sap-icon://accept"
                        ? "Available"
                        : "Not Available"
                })
            );

        });

        oTable.addItem(
            new sap.m.ColumnListItem({
                cells: aCells
            })
        );

    });
},

// Checkbox selection
onToggleComparePackage: function (oEvent) {

    let oCheckBox = oEvent.getSource();
    let oContext = oCheckBox.getBindingContext("comparisonModel");

    let oPackage = oContext.getObject();

    let oCompareModel = this.getView().getModel("compareModel");

    let aSelectedItems = oCompareModel.getProperty("/items") || [];

    if (oCheckBox.getSelected()) {

        let bAlreadyExists = aSelectedItems.some(function (o) {
            return o.PackageID === oPackage.PackageID;
        });

        if (!bAlreadyExists) {

            let oOriginalPackage = this._aAllPackages.find(function (o) {
                return o.PackageID === oPackage.PackageID;
            });

            aSelectedItems.push(oOriginalPackage);
        }

    } else {

        aSelectedItems = aSelectedItems.filter(function (o) {
            return o.PackageID !== oPackage.PackageID;
        });
    }

    // Update compare model
    oCompareModel.setProperty("/items", aSelectedItems);

    // Update checkbox status
    let aAllPackages = this.getView()
        .getModel("comparisonModel")
        .getProperty("/allPackages");

    aAllPackages.forEach(function (o) {
        o.Checked = aSelectedItems.some(function (s) {
            return s.PackageID === o.PackageID;
        });
    });

    let oComparisonModel = this.getView().getModel("comparisonModel");

    oComparisonModel.setProperty("/allPackages", aAllPackages);

    // Rebuild comparison
    this._refreshComparison();
},

_refreshComparison: function () {

    let oCompareModel = this.getView().getModel("compareModel");

    let aSelectedItems = oCompareModel.getProperty("/items") || [];

    if (!aSelectedItems.length) {
        MessageToast.show("Please select at least one package.");
        this.oCompareDialog.close();
        return;
    }

    let aSelectedPackages = aSelectedItems.map(function (oSelected) {

        let oPkg = this._aAllPackages.find(function (o) {
            return o.PackageID === oSelected.PackageID;
        });

        return {
            PackageID: oSelected.PackageID,
            PackageName: oPkg?.PackageName || oSelected.PackageName,
            Tier: this._normalizePackageTier(
                oPkg?.PreferredPackage || oSelected.PreferredPackage
            )
        };

    }.bind(this));

    let aColumns = [{
        key: "Application",
        label: "Feature"
    }];

    aSelectedPackages.forEach(function (oPkg, index) {

        aColumns.push({
            key: "Package" + (index + 1),
            label: oPkg.PackageName
        });

    });

    let aRows = this._aComparisonFeatures.map(function (oFeature) {

        let oRow = {
            Application: oFeature.Application
        };

        aSelectedPackages.forEach(function (oPkg, index) {

            let bEnabled = Number(oFeature[oPkg.Tier]) === 1;

            oRow["Package" + (index + 1)] = {
                src: bEnabled
                    ? "sap-icon://accept"
                    : "sap-icon://decline",

                color: bEnabled ? "Positive" : "Negative"
            };

        });

        return oRow;

    });

    let oComparisonModel = this.getView().getModel("comparisonModel");

    oComparisonModel.setProperty("/columns", aColumns);
    oComparisonModel.setProperty("/rows", aRows);

    this._buildComparisonTable();
}
    });
});
