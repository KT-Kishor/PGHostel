sap.ui.define([
    "sap/ui/core/format/DateFormat"
], function (DateFormat) {
    "use strict";

    // Grouped number output for the coupon amount formatters, same options as fromatNumber.
    function formatGroupedNumber(vValue) {
        if (vValue === "0" || vValue === 0) {
            return "0.00";
        }
        var numericValue = parseFloat(vValue);
        if (isNaN(numericValue)) {
            return "";
        }

        var oFormatOptions = {
            groupingBaseSize: 3,
            groupingSize: 2,
            minIntegerDigits: 1,
            minFractionDigits: 2,
            maxFractionDigits: 4
        };

        var oFloatFormat = sap.ui.core.format.NumberFormat.getFloatInstance(oFormatOptions);
        return oFloatFormat.format(numericValue);
    }

    function parseDDMMYYYY(sDate) {
        if (!sDate) return null;
        // Expected input: "19/11/2025"
        const parts = sDate.split("/");
        if (parts.length !== 3) return null;
        const [day, month, year] = parts.map(Number);
        return new Date(year, month - 1, day); // JS months are 0-based
    }

    function formatSupportDate(sDate) {
        if (!sDate || String(sDate).startsWith("1899-11-30")) {
            return "";
        }
        var oDateFormat = DateFormat.getDateInstance({
            pattern: "dd/MM/yyyy"
        });
        return oDateFormat.format(new Date(sDate));
    }

    function joinSupportParts(aParts) {
        return aParts.map(function (vValue) {
            return String(vValue || "").trim();
        }).filter(Boolean).join(" / ");
    }

    function joinSupportValues(aParts) {
        return aParts.map(function (vValue) {
            return String(vValue || "").trim();
        }).filter(Boolean).join(" ");
    }

    function formatAssignedDisplay(sName, sEmail) {
        sName = String(sName || "").trim();
        sEmail = String(sEmail || "").trim();
        if (!sName && !sEmail) return "";
        if (!sName) return sEmail;
        if (!sEmail || sEmail === sName) return sName;
        return sName + " (" + sEmail + ")";
    }
    return {
        formatDate: function (sDate) {
            if (sDate) {
                var oDateFormat = DateFormat.getDateInstance({
                    pattern: "dd/MM/yyyy"
                });
                return oDateFormat.format(new Date(sDate));
            }
            return sDate;
        },

        formatBookingDetailsTitle: function (sTitle, iCount) {
            var sText = sTitle ? sTitle.trim() : "";
            var iRows = Number(iCount) || 0;
            return sText + " (" + iRows + ")";
        },

        /**
         * Formats a resolved date, treating the backend placeholder date
         * (1899-11-30) and empty values as "not resolved yet".
         */
        formatResolvedDate: function (sDate) {
            if (!sDate) {
                return "";
            }

            if (sDate.toString().startsWith("1899-11-30")) {
                return "";
            }

            var oDateFormat = DateFormat.getDateInstance({
                pattern: "dd/MM/yyyy"
            });

            return oDateFormat.format(new Date(sDate));
        },
        formatDateString: function (sDate) {
            if (sDate) {
                return sDate.split("T")[0].split("-").reverse().join("/");
            }
            return "";
        },

        calculateFacilityTotal: function (fPrice, iDays) {
            if (!fPrice || !iDays) return "₹ 0";
            const fTotal = parseFloat(fPrice) * parseInt(iDays);
            return "₹ " + fTotal.toFixed(2);
        },

        // formatCurrency: function(fValue) {
        //     if (!fValue) return "₹ 0.00";
        //     return "₹ " + parseFloat(fValue).toFixed(2);
        // },

        calculateDays: function (sStartDate, sEndDate) {
            if (!sStartDate || !sEndDate) return 0;

            const aParts1 = sStartDate.split("/");
            const aParts2 = sEndDate.split("/");

            const oStart = new Date(aParts1[2], aParts1[1] - 1, aParts1[0]);
            const oEnd = new Date(aParts2[2], aParts2[1] - 1, aParts2[0]);

            const diffTime = oEnd - oStart;
            const iDays = Math.ceil(diffTime / (1000 * 3600 * 24));

            return iDays > 0 ? iDays : 0;
        },

        DateFormat: function (sDate) {
            if (sDate) {
                var oDateFormat = DateFormat.getDateInstance({
                    pattern: "dd/MM/yyyy"
                });
                return oDateFormat.format(new Date(sDate));
            }
            return sDate;
        },

        bytesToMB: function (bytes) {
            if (!bytes || isNaN(bytes)) {
                return "0 MB";
            }

            const mb = bytes / (1024 * 1024);
            return mb.toFixed(2) + " MB";
        },

        minDate: function (sStartDate) {
            if (!sStartDate) return null;
            const [d, m, y] = sStartDate.split("/");
            return new Date(`${y}-${m}-${d}`);
        },

        // formatCurrency: function(value, code) {
        //     if (value || value === 0) {
        //         var oCurrencyFormat = sap.ui.core.format.NumberFormat.getCurrencyInstance({
        //             currencyCode: false // hides the currency code like "INR"
        //         });
        //         var formatted = oCurrencyFormat.format(value);
        //         return code ? formatted + " " + code : formatted;
        //     }
        //     return "";
        // },

        formatPrice: function (price, currency) {
            if (!price || price === "" || price === 0) {
                return "";
            }

            var oCurrencyFormat = sap.ui.core.format.NumberFormat.getCurrencyInstance({
                currencyCode: true,
                minFractionDigits: 2,
                maxFractionDigits: 2
            });

            // Format value
            return oCurrencyFormat.format(Number(price), currency);
        },

        formatStartingPrice: function (currency, price) {

            if (!price || price === "" || price === 0) {
                return "";
            }

            var oCurrencyFormat = sap.ui.core.format.NumberFormat.getCurrencyInstance({
                currencyCode: true,
                minFractionDigits: 2,
                maxFractionDigits: 2
            });

            var formattedValue = oCurrencyFormat.format(Number(price), currency);
             var sLocale = localStorage.getItem("selectedLanguage") || "en";

var oResourceModel = new sap.ui.model.resource.ResourceModel({
    bundleName: "sap.ui.com.project1.i18n.i18n",
    bundleLocale: sLocale
});

var oBundle = oResourceModel.getResourceBundle();
var sStartingAt = oBundle.getText("StartingAt");

    return sStartingAt + " " + formattedValue;
        },

      formatCurrency: function (value, code) {
    var n = parseFloat(value);

    if (isNaN(n)) {
        return "";
    }

    var oFormat = sap.ui.core.format.NumberFormat.getFloatInstance({
        groupingEnabled: true,
        minFractionDigits: 2,
        maxFractionDigits: 2
    }, new sap.ui.core.Locale("en-IN"));

    var formatted = oFormat.format(n);

    return code ? formatted + " " + code : formatted;
},

        getImageSrc: function (base64Str) {
            if (base64Str) {
                return "data:image/png;base64," + base64Str;
            }
            return ""; // fallback
        },

        fromatNumber: function (currencyOrValue, totalAmount, amountInINR) {
            var avalue;

            // If only one argument passed, treat it as value to format
            if (totalAmount === undefined && amountInINR === undefined) {
                avalue = currencyOrValue;
            } else {
                // Multiparameter call from multi-part binding
                avalue = currencyOrValue === "INR" ? totalAmount : amountInINR;
            }

            if (avalue === "0" || avalue === 0) {
                return "0.00";
            }
            var numericValue = parseFloat(avalue);
            if (isNaN(numericValue)) {
                return "";
            }

            var oFormatOptions = {
                groupingBaseSize: 3,
                groupingSize: 2,
                minIntegerDigits: 1,
                minFractionDigits: 2,
                maxFractionDigits: 4
            };

            var oFloatFormat = sap.ui.core.format.NumberFormat.getFloatInstance(oFormatOptions);
            return oFloatFormat.format(numericValue);
        },

        formatObjectStatus: function (sStatus) {
            switch (sStatus) {
                case "New":
                    return "Indication06";
                case "Confirmed":
                    return "Indication05";
                case "Renew":
                    return "Indication03";
                case "Active":
                    return "Success";
                case "Approved":
                    return "Success";
                case "Inactive":
                    return "Error";
                case "Rejected":
                    return "Error";
                case "Pending":
                    return "Error";
                case "In Progress":
                    return "Indication03";
                case "Resolved":
                    return "Indication04";
                case "Submitted":
                    return "Indication03";
                case "Company":
                    return "Indication13";
                case 'Employee':
                    return "Success";
                case 'Draft':
                    return "Indication17";
                case "Onboarded":
                    return "Success";
                case "Rejected":
                    return "Error";
                case "Offer Sent":
                    return "Indication06";
                case "Received":
                    return "Success";
                case "Invoiced":
                    return "Success";
                case "Payment Received":
                    return "Success";
                case "Invoice Sent":
                    return "Indication03";
                case "Send back by account":
                    return "Indication06";
                case "PDF Generated":
                    return "Indication18";
                case "Send back by manager":
                    return "Information";
                case "Paid":
                    return "Success";
                case "Available":
                    return "Success"
                case "Returned":
                    return "Success"
                case "Trashed":
                    return "Error"
                case "Assigned":
                    return "Indication03"
                case "Completed":
                    return "Success"
                case "Transferred":
                    return "Warning"
                case "Saved":
                    return "Indication03";
                case "Payment Partially":
                    return "Indication01";
                case "Recovered":
                    return "Success"
                case "Pending":
                    return "Indication01"
                case "Open":
                    return "Indication01"
                case "In Progress":
                    return "Warning"
                case "Damage Raised":
                    return "Error";
                case "Damage Claimed":
                    return "Success"
                case "Partially Recovered":
                    return "Indication06"
                case "Confirmed":
                    return "Success"
                case "Paid":
                    return "Success"
                case "Refund":
                    return "Information"
                default:
                    return "Indication01";

            }
        },

        // Account status label/state for the Reset Passwords dialog: a user
        // without an explicit status is treated as an active account.
        formatAccountStatus: function (sStatus) {
            return sStatus || "Active";
        },

        formatAccountStatusState: function (sStatus) {
            switch (sStatus || "Active") {
                case "Active":
                    return "Success";
                case "Inactive":
                    return "Error";
                default:
                    return "Indication01";
            }
        },

        formatDiscount: function (sDiscountType, vDiscountValue, sCurrency) {
            if (!sDiscountType) {
                return "";
            }

            if (sDiscountType === "Percentage") {
                return vDiscountValue + " %";
            } else if (sDiscountType === "Fixed Amount") {
                var sAmount = formatGroupedNumber(vDiscountValue);
                return sCurrency ? sAmount + " " + sCurrency : sAmount;
            }

            return vDiscountValue;
        },

        formatAmountINR: function (vValue, sCurrency) {
            if (vValue === null || vValue === undefined || vValue === "") {
                return "";
            }
            var sAmount = formatGroupedNumber(vValue);
            return sCurrency ? sAmount + " " + sCurrency : sAmount;
        },

        formatStatusState: function (sStatus) {
            if (sStatus === "Active") {
                return "Success";   // Green
            }

            if (sStatus === "Inactive") {
                return "Error";     // Red
            }

            return "None";
        },
        formatComplaintDisplayDate: function (vDate) {
            if (!vDate) {
                return "";
            }

            const aParts = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(String(vDate));
            if (aParts && aParts[1] === "1899") {
                return "";
            }
            return aParts ? `${aParts[3]}/${aParts[2]}/${aParts[1]}` : String(vDate);
        },

        formatCustomerTypeValue: function (sType, sValue) {
            if (sValue && sValue !== "") {
                return `${sType} (${sValue}%)`;
            }
            return sType;
        },
        formatRoomWithRoomNo: function (sRoom, sRoomNo) {
            var sRoomText = (sRoom || "").trim();
            var sRoomNoText = (sRoomNo || "").toString().trim();

            if (sRoomText && sRoomNoText) {
                return sRoomText + " (Room No: " + sRoomNoText + ")";
            }

            if (sRoomText) {
                return sRoomText;
            }

            if (sRoomNoText) {
                return "Room No: " + sRoomNoText;
            }

            return "";
        },
        formatShortFileType: function (mime) {
            if (!mime) return "";

            const map = {
                "application/pdf": "pdf",
                "image/jpeg": "jpg",
                "image/png": "png",
                "image/jpg": "jpg",
                "image/gif": "gif",
                "application/msword": "doc",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
                "application/vnd.ms-excel": "xls",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
                "text/plain": "txt"
            };

            // Known type?
            if (map[mime]) return map[mime];

            // Fallback → take last part after slash:
            // e.g. "application/zip" → "zip"
            const parts = mime.split("/");
            return parts.length > 1 ? parts.pop() : mime;
        },
        formatFileSize: function (bytes) {
            if (!bytes || isNaN(bytes)) return "";

            if (bytes < 1024) return bytes + " B";
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";

            return (bytes / (1024 * 1024)).toFixed(2) + " MB";
        },
        fileTooltip: function (oData) {
            if (!oData) return "";

            const mime = oData.DocumentType;   // ✅ FIX
            const size = oData.size;

            let readable = "";
            if (size) {
                if (size < 1024) readable = size + " B";
                else if (size < 1024 * 1024) readable = (size / 1024).toFixed(1) + " KB";
                else readable = (size / (1024 * 1024)).toFixed(2) + " MB";
            }

            return `Type: ${mime}\nSize: ${readable}`;
        },
        VRD_formatFacilityPrice: function (price, currency, unitText) {
            if (price === "" || price === null || price === undefined) {
                return "";
            }

            if (Number(price) === 0) {
                return "Complimentary";
            }

            var oFormat = sap.ui.core.format.NumberFormat.getFloatInstance({
                groupingBaseSize: 3,
                groupingSize: 2,
                minIntegerDigits: 1,
                minFractionDigits: 2,
                maxFractionDigits: 2
            });

            var formattedPrice = oFormat.format(Number(price));

               var oBundle = this.getView()
        .getModel("i18n")
        .getResourceBundle();

              var sStartingAt = oBundle.getText("StartingAt");

              var result = sStartingAt + " - " + formattedPrice;
            if (currency) {
                result += " " + currency;
            }
            if (unitText) {
                result += " / " + unitText;
            }

            return result;
        },
        formatFacilityPrice: function (price, currency, unitText, totalTime) {
            if (!price || !currency || !unitText) {
                return "";
            }

            // Default hour = 1 if not provided
            if (unitText === "Per Hour") {
                const hours = totalTime && Number(totalTime) > 0 ? totalTime : 1;
                return `${price} ${currency} (${hours} Hour)`;
            }

            // Other units
            return `${price} ${currency} ${unitText}`;
        },
        formatPerDayText: function (sPriceType, iDays) {
            if (sPriceType === "Per Day") {
                return iDays ? iDays + " Days" : "";
            }
            return "";
        },

        formatPerMonthYearText: function (sPriceType, iMonths) {

            if (sPriceType === "Per Month") {
                return iMonths + (iMonths > 1 ? " Months" : " Month");
            }

            if (sPriceType === "Per Year") {
                return iMonths + (iMonths > 1 ? " Years" : " Year");
            }

            return "";
        },
        formatDurationText: function (sPriceType, iMonths, iDays) {

            if (sPriceType === "Per Day") {
                return iDays ? iDays + " Days" : "";
            }

            if (sPriceType === "Per Month") {
                return iMonths ? iMonths + (iMonths > 1 ? " Months" : " Month") : "";
            }

            if (sPriceType === "Per Year") {
                return iMonths ? iMonths + (iMonths > 1 ? " Years" : " Year") : "";
            }

            return "";
        },

        formatMonthlyPaymentText: function (iSelectedPerson, sSelectedPriceType) {

            // Guard: missing values
            if (!sSelectedPriceType) {
                return "";
            }

            // Multiple persons
            if (iSelectedPerson > 1) {
                if (sSelectedPriceType === "Per Month") {
                    return "You need to pay monthly for each person";
                }
                if (sSelectedPriceType === "Per Year") {
                    return "You need to pay yearly for each person";
                }
            }

            // Single or less than one person
            if (iSelectedPerson <= 1) {
                if (sSelectedPriceType === "Per Month") {
                    return "You need to pay every month";
                }
                if (sSelectedPriceType === "Per Year") {
                    return "You need to pay every year";
                }

            }
            return "";
        },

        displayFormatDate: function (sDate) {
            if (!sDate) {
                return "";
            }

            const oDate = new Date(sDate);

            // Handle invalid / default backend dates like 1899-11-30
            if (
                isNaN(oDate.getTime()) ||
                oDate.getFullYear() <= 1900
            ) {
                return "";
            }

            const oDateFormat = sap.ui.core.format.DateFormat.getDateInstance({
                pattern: "dd/MM/yyyy"
            });

            return oDateFormat.format(oDate);
        },
        getI18nText: function (sKey) {
            if (!sKey) {
                return "";
            }
            var oResourceBundle = this.getView().getModel("i18n").getResourceBundle();
            return oResourceBundle.getText(sKey);
        },

        /**
         * Resolves the translated description key based on expanded state.
         */
      getI18nDescription: function (sDescKey) {
    if (!sDescKey) {
        return "";
    }
    
    var oResourceBundle = this.getView().getModel("i18n").getResourceBundle();
    return oResourceBundle.getText(sDescKey);
},
 
formatDateTime: function (sDate) {
    if (!sDate) {
        return "";
    }

    var oDate = new Date(sDate);

    if (isNaN(oDate.getTime())) {
        return "";
    }

    var aParts = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true
    }).formatToParts(oDate);

    var oParts = {};

    aParts.forEach(function (oPart) {
        oParts[oPart.type] = oPart.value;
    });

    return oParts.day + "/" +
        oParts.month + "/" +
        oParts.year + " " +
        oParts.hour + ":" +
        oParts.minute + " " +
        oParts.dayPeriod.toUpperCase();
},

        getDurationValue: function (sType, iTotalDays, iSelectedMonths) {

            if (!sType) {
                return "";
            }

            if (sType === "Per Day") {
                return iTotalDays || 0;
            }

            if (sType === "Per Month" || sType === "Per Year") {
                return iSelectedMonths || 0;
            }

            return "";
        }
        ,
        formatCGSTLabel: function (sGSTValue) {

            const gst = Number(sGSTValue) || 0;
            const cgst = gst;

            return `CGST (${cgst}%):`;
        },
        formatSGSTLabel: function (sGSTValue) {

            const gst = Number(sGSTValue) || 0;
            const sgst = gst;

            return `SGST (${sgst}%):`;
        },
        formatIGSTLabel: function (sGSTValue) {

            const gst = Number(sGSTValue) || 0;
            const igst = gst;

            return `IGST (${igst}%):`;
        },
        joinWithSlash: function (mode, txnId) {
            if (!mode && !txnId) return "";
            if (!mode) return txnId;
            if (!txnId) return mode;
            return mode + " / " + txnId;
        },

        // Merges the assigned employee's name and email into a single display
        // value: "UserName (EmailID)". Falls back to whichever part exists.
        formatAssignedNameAndEmail: function (sAssignedName, sAssignedTo) {
            return formatAssignedDisplay(sAssignedName, sAssignedTo);
        },

        formatSupportRaisedBy: function (sRaisedBy, sEmail, sCreatedDate) {
            return joinSupportValues([sRaisedBy, sEmail, formatSupportDate(sCreatedDate)]);
        },

        formatSupportAssigned: function (sAssignedName, sAssignedTo, sAssignedDate) {
            return joinSupportValues([
                formatAssignedDisplay(sAssignedName, sAssignedTo),
                formatSupportDate(sAssignedDate)
            ]);
        },

        joinSupportLabel: function () {
            return joinSupportParts(Array.prototype.slice.call(arguments));
        },


        canEditComplaint: function (sStatus) {
            if (!sStatus) {
                return false;
            }
            const status = sStatus.trim().toLowerCase();
            return status !== "in progress" && status !== "resolved";
        },

        canEditComplaintForBooking: function (sBookingStatus) {
            const sStatus = String(sBookingStatus || "").trim().toLowerCase();
            return !!sStatus && sStatus !== "completed";
        },

        canEditSupport: function (sStatus) {
            if (!sStatus) {
                return false;
            }
            return sStatus.trim().toLowerCase() === "open";
        },

        formatAgeFromDOBOrAge: function (sDateValue) {
            // sDateValue is the value from BookingView>Age field, which contains a date string like "2016-04-19"
            if (!sDateValue || sDateValue === "") {
                return "";
            }

            // First, check if it's already a numeric age (like "25")
            const ageNum = parseInt(sDateValue, 10);
            if (!isNaN(ageNum) && ageNum.toString() === sDateValue.trim()) {
                // It's a plain number, treat as already calculated age
                if (ageNum === 0) {
                    return "0 years";
                } else if (ageNum === 1) {
                    return "1 year";
                } else {
                    return ageNum + " years";
                }
            }

            // Otherwise, it's a date string - parse it
            let birthDate;
            if (typeof sDateValue === 'string') {
                // Handle YYYY-MM-DD format from backend (e.g., "2016-04-19")
                let parts
                if (sDateValue.includes("/")) {
                    sDateValue.split("/").reverse().join("-"); // Convert "19/04/2016" to "2016-04-19"
                }
                parts = sDateValue.split("-");
                if (parts.length === 3) {
                    birthDate = new Date(parts[0], parts[1] - 1, parts[2]);
                } else {
                    // Try parsing as-is (could be other format)
                    birthDate = new Date(sDateValue);
                }
            } else if (sDateValue instanceof Date) {
                birthDate = sDateValue;
            } else {
                return "";
            }

            // Check if date is valid
            if (isNaN(birthDate.getTime())) {
                return sDateValue; // Return raw value if can't parse
            }

            // Calculate age
            const today = new Date();
            let age = today.getFullYear() - birthDate.getFullYear();
            const monthDiff = today.getMonth() - birthDate.getMonth();
            const dayDiff = today.getDate() - birthDate.getDate();

            // Adjust age if birthday hasn't occurred yet this year
            if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
                age--;
            }

            // Format with "year" or "years"
            if (age < 0) {
                return "";
            } else if (age === 0) {
                return "0 years";
            } else if (age === 1) {
                return "1 year";
            } else {
                return age + " years";
            }
        },

        formatBranchNames: function (sBranchCodes, aBranches) {
            if (!sBranchCodes || !aBranches || !Array.isArray(aBranches)) {
                return "";
            }

            const aCodes = sBranchCodes.split(",").map(code => code.trim());

            const aNames = aCodes.map(code => {
                const oBranch = aBranches.find(branch => branch.BranchID === code);
                return oBranch ? oBranch.Name : code;
            });

            return aNames.join(", ");
        },

        formatFullAddress: function (sAddress, sCity, sState, sCountry) {
            return [sAddress, sCity, sState, sCountry]
                .map(part => (part || "").trim())
                .filter(Boolean)
                .join(", ");
        },

        formatBranchAddress: function (oBranch) {
            return [oBranch.Address, oBranch.City, oBranch.Pincode, oBranch.State, oBranch.Country]
                .map(part => String(part ?? "").trim())
                .filter(Boolean)
                .join(", ");
        },

        formatSelectionMode: function (sValue) {

            if (!sValue) {
                return "";
            }

            var aModes = sValue
                .split(",")
                .filter(Boolean);

            var oMap = {
                "SINGLE": "Per Room",
                "QTY": "Per Quantity",
                "PERSON": "Per Person",
                "PERSON_QTY": "Per Package"
            };

            return aModes.map(function (sMode) {
                return oMap[sMode] || sMode;
            }).join(", ");

        },
        formatFacilityDetails: function (
            iQty,
            sPrice,
            sCurrency,
            sChargeType
        ) {

            var aText = [];

            // Quantity
            if (iQty && iQty !== 0) {
                aText.push("Minimum quantity " + iQty);
            }

            // Price
            if (sPrice && parseFloat(sPrice) !== 0) {

                var sFormattedPrice =
                    parseFloat(sPrice).toFixed(2);

                aText.push(
                    "with a price of " +
                    sFormattedPrice +
                    " " +
                    (sCurrency || "")
                );
            }

            // Charge Type Mapping
            var oChargeTypeMap = {
                "SINGLE": "Per Room",
                "QTY": "Per Quantity",
                "PERSON": "Per Person",
                "PERSON_QTY": "Per Package",
                "Entire Booking": "Once Per Booking"
            };

            // Billing Frequency
            if (sChargeType) {

                var sDisplayChargeType =
                    oChargeTypeMap[sChargeType] || sChargeType;

                aText.push("Charged " + sDisplayChargeType);
            }

            // If no values available
            if (aText.length === 0) {
                return "-";
            }

            return aText.join(" ");

        },

        statusFormatter: function (sDueAmount, sReceivedAmount) {

            const dueAmount = parseFloat(sDueAmount) || 0;
            const receivedAmount = parseFloat(sReceivedAmount) || 0;

            if (receivedAmount <= 0) {
                return "Submitted";
            }

            if (dueAmount === 0) {
                return "Payment Received";
            }

            return "Payment Partially";
        },
        showReturnDeposit: function (sStatus, sDepositAmount) {
    return sStatus === "Completed" && Number(sDepositAmount) > 0;
},
formatTaxAmount: function (sIGST, sCGST, sSGST, sCurrency) {

    var format = function (v) {
        if (!v && v !== 0) {
            return "";
        }

        return sap.ui.core.format.NumberFormat.getFloatInstance({
            groupingBaseSize: 3,
            groupingSize: 2,
            minFractionDigits: 2,
            maxFractionDigits: 4
        }).format(parseFloat(v));
    };

    if (sIGST) {
        return "IGST : " + format(sIGST) + " " + sCurrency;
    }

    var aTaxes = [];

    if (sCGST) {
        aTaxes.push("CGST : " + format(sCGST) + " " + sCurrency);
    }

    if (sSGST) {
        aTaxes.push("SGST : " + format(sSGST) + " " + sCurrency);
    }

    return aTaxes.join(" | ");
}

    }
});
