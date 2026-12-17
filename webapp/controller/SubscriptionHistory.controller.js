sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/ui/export/Spreadsheet"
], function (BaseController, JSONModel, MessageToast, Spreadsheet) {
    "use strict";

    const STATUS_STATES = {
        Subscribed: "Success",
        Upgraded: "Information",
        Downgraded: "Error",
        "Free Trial": "Warning"
    };

    return BaseController.extend("sap.ui.com.project1.controller.SubscriptionHistory", {
        onInit: function () {
            this.setModel(new JSONModel({ items: [], count: 0 }), "subscriptionHistory");
            this.setModel(new JSONModel([]), "subscriptionVendors");
            this.setModel(new JSONModel([]), "subscriptionPackages");
            this._vendorOptions = new Map();
            this._packageOptions = new Set();
            this._aCachedRows = [];
            this.getOwnerComponent().getRouter().getRoute("RouteSubscriptionHistory").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function () {
            try {
                this.getBusyDialog();
                if (!(await this.commonLoginFunction("ManageVendor"))) {
                    return;
                }
                this._vendorOptions = new Map();
                this._packageOptions = new Set();
                this._aCachedRows = [];
                this.getModel("subscriptionVendors").setData([]);
                this.getModel("subscriptionPackages").setData([]);
                this._resetFilterControls();
                const oCriteria = this._getFilterCriteria();
                if (oCriteria) {
                    await this._fetchSubscriptionHistory(oCriteria, true);
                }
            } catch (err) {
                MessageToast.show(err.message || err.responseText || this._text("subscriptionHistoryLoadFailed"));
            } finally {
                this.closeBusyDialog();
            }
        },

        _resetFilterControls: function () {
            ["SH_vendorFilter", "SH_packageFilter", "SH_statusFilter"].forEach(function (sId) {
                const oControl = this.byId(sId);
                if (oControl) {
                    oControl.setSelectedKey("");
                    if (oControl.setValue) {
                        oControl.setValue("");
                    }
                }
            }, this);
            this._setFinancialYearDateRange();
            this._setDateValueState("None", "");
        },

        _getFinancialYearDates: function () {
            const oToday = new Date();
            const iYear = oToday.getFullYear();
            const iMonth = oToday.getMonth();
            if (iMonth >= 3) {
                return {
                    dFrom: new Date(iYear, 3, 1),
                    dTo: new Date(iYear + 1, 2, 31)
                };
            }
            return {
                dFrom: new Date(iYear - 1, 3, 1),
                dTo: new Date(iYear, 2, 31)
            };
        },

        _setFinancialYearDateRange: function () {
            const oRange = this.byId("SH_dateRange");
            if (!oRange) {
                return;
            }
            const oDates = this._getFinancialYearDates();
            oRange.setDateValue(oDates.dFrom);
            oRange.setSecondDateValue(oDates.dTo);
        },

        _setDateValueState: function (sState, sText) {
            const oRange = this.byId("SH_dateRange");
            if (oRange) {
                oRange.setValueState(sState);
                oRange.setValueStateText(sText);
            }
        },

        _getFilterCriteria: function () {
            const oVendor = this.byId("SH_vendorFilter");
            const oPackage = this.byId("SH_packageFilter");
            const oStatus = this.byId("SH_statusFilter");
            const oRange = this.byId("SH_dateRange");

            const sVendorKey = oVendor ? String(oVendor.getSelectedKey() || "").trim() : "";
            const sVendorValue = oVendor ? String(oVendor.getValue() || "").trim() : "";
            const sVendorText = sVendorKey ? "" : sVendorValue;
            let sVendorName = "";
            let sVendorEmail = "";
            if (sVendorKey) {
                const oVendorData = this._vendorOptions ? this._vendorOptions.get(sVendorKey) : null;
                if (oVendorData) {
                    sVendorName = String(oVendorData.VendorName || "").trim();
                    sVendorEmail = String(oVendorData.VendorEmail || "").trim();
                }
            }

            const sPackageKey = oPackage ? String(oPackage.getSelectedKey() || "").trim() : "";
            const sPackageValue = oPackage ? String(oPackage.getValue() || "").trim() : "";
            const sPackageText = sPackageKey ? "" : sPackageValue;

            const sStatus = oStatus ? String(oStatus.getSelectedKey() || "").trim() : "";

            const dFrom = oRange ? oRange.getDateValue() : null;
            const dTo = oRange ? oRange.getSecondDateValue() : null;
            const bHasFrom = !!dFrom;
            const bHasTo = !!dTo;

            if ((bHasFrom && !bHasTo) || (!bHasFrom && bHasTo) || (bHasFrom && bHasTo && dFrom > dTo)) {
                this._setDateValueState("Error", this._text("subscriptionDateRangeValidation"));
                return null;
            }
            this._setDateValueState("None", "");

            const dStart = bHasFrom ? new Date(dFrom) : null;
            const dEnd = bHasTo ? new Date(dTo) : null;
            if (dStart) {
                dStart.setHours(0, 0, 0, 0);
            }
            if (dEnd) {
                dEnd.setHours(23, 59, 59, 999);
            }

            return {
                VendorKey: sVendorKey,
                VendorName: sVendorName,
                VendorEmail: sVendorEmail,
                VendorText: sVendorText,
                PackageKey: sPackageKey,
                PackageText: sPackageText,
                Status: sStatus,
                StartDate: dStart,
                EndDate: dEnd
            };
        },

        _hasActiveFilters: function (oCriteria) {
            return !!(oCriteria && (
                oCriteria.VendorKey || oCriteria.VendorText ||
                oCriteria.PackageKey || oCriteria.PackageText ||
                oCriteria.Status || oCriteria.StartDate || oCriteria.EndDate
            ));
        },

        _buildRequestParams: function (oCriteria) {
            const oParams = {};
            if (oCriteria.VendorEmail) {
                oParams.VendorEmail = oCriteria.VendorEmail;
            } else if (!oCriteria.VendorKey && oCriteria.VendorText) {
                oParams.VendorEmail = oCriteria.VendorText;
            }
            if (oCriteria.PackageKey) {
                oParams.PackageName = oCriteria.PackageKey;
            } else if (oCriteria.PackageText) {
                oParams.PackageName = oCriteria.PackageText;
            }
            if (oCriteria.Status) {
                oParams.Status = oCriteria.Status;
            }
            if (oCriteria.StartDate) {
                oParams.StartDate = this._formatDateForBackend(oCriteria.StartDate);
            }
            if (oCriteria.EndDate) {
                oParams.EndDate = this._formatDateForBackend(oCriteria.EndDate);
            }
            return oParams;
        },

        _formatDateForBackend: function (oDate) {
            const iYear = oDate.getFullYear();
            const sMonth = String(oDate.getMonth() + 1).padStart(2, "0");
            const sDay = String(oDate.getDate()).padStart(2, "0");
            return iYear + "-" + sMonth + "-" + sDay;
        },

        _matchesCriteria: function (oRow, oCriteria) {
            if (oCriteria.VendorKey) {
                if (oRow.VendorGroup !== oCriteria.VendorKey) {
                    return false;
                }
            } else if (oCriteria.VendorText) {
                if (String(oRow.VendorGroup || "").toLowerCase().indexOf(oCriteria.VendorText.toLowerCase()) === -1) {
                    return false;
                }
            }
            if (oCriteria.PackageKey) {
                if (String(oRow.PackageName || "").trim() !== oCriteria.PackageKey) {
                    return false;
                }
            } else if (oCriteria.PackageText) {
                if (String(oRow.PackageName || "").toLowerCase().indexOf(oCriteria.PackageText.toLowerCase()) === -1) {
                    return false;
                }
            }
            if (oCriteria.Status && oRow.Status !== oCriteria.Status) {
                return false;
            }
            if (oCriteria.StartDate || oCriteria.EndDate) {
                const oDay = oRow.DateTimeDay;
                if (!oDay) {
                    return false;
                }
                if (oCriteria.StartDate && oDay.time < oCriteria.StartDate.getTime()) {
                    return false;
                }
                if (oCriteria.EndDate && oDay.time > oCriteria.EndDate.getTime()) {
                    return false;
                }
            }
            return true;
        },

        _extractRows: function (oResponse) {
            if (Array.isArray(oResponse?.data)) {
                return oResponse.data;
            }
            return Array.isArray(oResponse) ? oResponse : [];
        },

        _mapRows: function (aItems) {
            return aItems.map(function (oItem) {
                const sName = String(oItem.VendorName || "").trim();
                const sEmail = String(oItem.VendorEmail || "").trim();
                const sVendor = sName && sEmail ? sEmail + " (" + sName + ")"
                    : (sEmail || sName);
                const dDateTime = new Date(oItem.DateTime);
                return {
                    ...oItem,
                    VendorGroup: sVendor,
                    DateTimeSort: isNaN(dDateTime.getTime()) ? 0 : dDateTime.getTime(),
                    DateTimeDay: this._toIstDate(oItem.DateTime)
                };
            }.bind(this));
        },

        _backendIgnoredFilters: function (aRows, oCriteria) {
            if (!this._hasActiveFilters(oCriteria)) {
                return false;
            }
            return aRows.some(function (oRow) {
                return !this._matchesCriteria(oRow, oCriteria);
            }.bind(this));
        },

        _readAllRows: async function () {
            const oResponse = await this.ajaxReadWithJQuery("SubscriptionHistory", {}, false);
            if (oResponse?.success === false || oResponse?.error) {
                throw new Error(this._text("subscriptionHistoryLoadFailed"));
            }
            return this._mapRows(this._extractRows(oResponse));
        },

        _fetchSubscriptionHistory: async function (oCriteria, bInitial) {
            const oParams = this._buildRequestParams(oCriteria);
            const bFiltered = this._hasActiveFilters(oCriteria);
            let aRows = null;
            try {
                const oResponse = await this.ajaxReadWithJQuery("SubscriptionHistory", oParams, false);
                if (oResponse?.success === false || oResponse?.error) {
                    throw new Error(this._text("subscriptionHistoryLoadFailed"));
                }
                const aMapped = this._mapRows(this._extractRows(oResponse));
                if (bFiltered && this._backendIgnoredFilters(aMapped, oCriteria)) {
                    const aAllRows = await this._readAllRows();
                    this._aCachedRows = aAllRows.slice();
                    aRows = aAllRows.filter(oRow => this._matchesCriteria(oRow, oCriteria));
                } else {
                    if (bInitial || !bFiltered) {
                        this._aCachedRows = aMapped.slice();
                    }
                    aRows = aMapped;
                }
            } catch (err) {
                try {
                    const aAllRows = await this._readAllRows();
                    this._aCachedRows = aAllRows.slice();
                    aRows = aAllRows.filter(oRow => this._matchesCriteria(oRow, oCriteria));
                } catch (fallbackErr) {
                    if (!this._aCachedRows.length) {
                        throw err;
                    }
                    aRows = this._aCachedRows.filter(oRow => this._matchesCriteria(oRow, oCriteria));
                }
            }

            if (!Array.isArray(aRows)) {
                aRows = [];
            }
            this._setRows(aRows);
        },

        _setRows: function (aRows) {
            const aOptionSource = this._aCachedRows.length ? this._aCachedRows : aRows;
            this._buildFilterModels(aOptionSource);
            const oModel = this.getModel("subscriptionHistory");
            oModel.setSizeLimit(Math.max(100, aRows.length));
            oModel.setProperty("/items", aRows);
            oModel.setProperty("/count", aRows.length);
        },

        _toIstDate: function (vDateTime) {
            if (!vDateTime) {
                return null;
            }
            const dDate = new Date(vDateTime);
            if (isNaN(dDate.getTime())) {
                return null;
            }
            const aParts = new Intl.DateTimeFormat("en-IN", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            }).formatToParts(dDate);
            const oParts = {};
            aParts.forEach(function (oPart) {
                oParts[oPart.type] = oPart.value;
            });
            const dIstDate = new Date(Number(oParts.year), Number(oParts.month) - 1, Number(oParts.day));
            return {
                time: dIstDate.getTime()
            };
        },

        _buildFilterModels: function (aRows) {
            aRows.forEach(function (oRow) {
                if (oRow.VendorGroup && !this._vendorOptions.has(oRow.VendorGroup)) {
                    this._vendorOptions.set(oRow.VendorGroup, {
                        VendorGroup: oRow.VendorGroup,
                        VendorName: oRow.VendorName || "",
                        VendorEmail: oRow.VendorEmail || ""
                    });
                }
                const sPackage = String(oRow.PackageName || "").trim();
                if (sPackage) {
                    this._packageOptions.add(sPackage);
                }
            }, this);

            const aVendors = Array.from(this._vendorOptions.values()).sort(function (a, b) {
                return String(a.VendorEmail || "").localeCompare(String(b.VendorEmail || ""));
            });
            this.getModel("subscriptionVendors").setData(aVendors);
            this.getModel("subscriptionPackages").setData(
                Array.from(this._packageOptions).sort().map(function (PackageName) {
                    return { PackageName: PackageName };
                })
            );

            const oVendorCombo = this.byId("SH_vendorFilter");
            if (oVendorCombo) {
                oVendorCombo.setFilterFunction(function (sTerm, oItem) {
                    const sSearch = String(sTerm || "").toLowerCase();
                    const sText = String(oItem.getText() || "").toLowerCase();
                    const sEmail = String(oItem.getAdditionalText() || "").toLowerCase();
                    return sText.indexOf(sSearch) > -1 || sEmail.indexOf(sSearch) > -1;
                });
            }
        },

        onFilterChange: async function () {
            if (this._bClearingFilters || this._bFilterBusy) {
                return;
            }
            const oCriteria = this._getFilterCriteria();
            if (!oCriteria) {
                return;
            }
            this._bFilterBusy = true;
            this.getBusyDialog();
            try {
                await this._fetchSubscriptionHistory(oCriteria, false);
            } catch (err) {
                MessageToast.show(err.message || this._text("subscriptionHistoryLoadFailed"));
            } finally {
                this._bFilterBusy = false;
                this.closeBusyDialog();
            }
        },

        onClearFilters: function () {
            ["SH_vendorFilter", "SH_packageFilter", "SH_statusFilter"].forEach(function (sId) {
                const oControl = this.byId(sId);
                if (oControl) {
                    oControl.setSelectedKey("");
                    if (oControl.setValue) {
                        oControl.setValue("");
                    }
                }
            }, this);

            const oRange = this.byId("SH_dateRange");
            this._bClearingFilters = true;
            try {
                if (oRange && (oRange.getDateValue() || oRange.getSecondDateValue() || oRange.getValue())) {
                    oRange.setDateValue(null);
                    oRange.setSecondDateValue(null);
                    oRange.setValue("");
                } else {
                    this._setFinancialYearDateRange();
                }
                this._setDateValueState("None", "");
            } finally {
                this._bClearingFilters = false;
            }
        },

        onDownloadSubscriptionHistory: function () {
            const aRows = this.getModel("subscriptionHistory").getProperty("/items") || [];
            if (!aRows.length) {
                MessageToast.show(this._text("noSubscriptionHistoryFound"));
                return;
            }
            const aColumns = [
                { label: this._text("vendor"), property: "VendorGroup", type: "string" },
                { label: this._text("packageName"), property: "PackageName", type: "string" },
                { label: this._text("DateTime"), property: "DateTimeDisplay", type: "string" },
                { label: this._text("Comment"), property: "Comment", type: "string" },
                { label: this._text("status"), property: "Status", type: "string" }
            ];
            const aData = aRows.map(function (oRow) {
                return {
                    ...oRow,
                    DateTimeDisplay: this.Formatter.formatDateTime(oRow.DateTime)
                };
            }.bind(this));
            const oSettings = {
                workbook: {
                    columns: aColumns,
                    context: {
                        sheetName: this._text("subscriptionHistory")
                    }
                },
                dataSource: aData,
                fileName: "Subscriptions_History.xlsx",
                worker: false
            };
            const oSheet = new Spreadsheet(oSettings);
            oSheet.build().then(function () {
                MessageToast.show(this._text("MSdownloadedsuccess"));
            }.bind(this)).catch(function () {
                MessageToast.show(this._text("MSdownloadfailed"));
            }.bind(this)).finally(function () {
                oSheet.destroy();
            });
        },

        formatStatusState: function (sStatus) {
            return STATUS_STATES[sStatus] || "None";
        },

        getGroupHeader: function (oGroup) {
            return this.getStyledGroupHeader({ key: oGroup.key });
        },

        _text: function (sKey, aArgs) {
            return this.getModel("i18n").getResourceBundle().getText(sKey, aArgs);
        },

        onNavBack: function () {
            this.getRouter().navTo("TilePage");
        },

        onHome: function () {
            this.CommonLogoutFunction();
        }
    });
});
