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

    return BaseController.extend("sap.ui.com.project1.controller.SubscriptionHistoryDetails", {
        onInit: function () {
            this.setModel(new JSONModel({ items: [], count: 0 }), "subscriptionHistoryDetails");
            this.setModel(new JSONModel([]), "subscriptionHistoryDetailsPackages");
            this.setModel(new JSONModel([]), "subscriptionHistoryDetailsSubscriptions");
            this.setModel(new JSONModel([]), "subscriptionHistoryDetailsVendors");
            this.setModel(new JSONModel({ isSuperAdmin: false }), "subscriptionHistoryDetailsUI");
            this._aCachedRows = [];
            this._packageOptions = new Set();
            this._subscriptionOptions = new Set();
            this._vendorOptions = new Map();
            this.getOwnerComponent().getRouter().getRoute("RouteSubscriptionHistoryDetails").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function () {
            try {
                this.getBusyDialog();
                if (!(await this.commonLoginFunction("Booking"))) {
                    return;
                }

                const sRole = String(this.getModel("LoginModel").getProperty("/Role") || "").trim();
                const bIsSuperAdmin = sRole === "SuperAdmin";
                const sEmail = String(this.getModel("LoginModel").getProperty("/EmailID") || "").trim();
                this._aCachedRows = [];
                this._packageOptions = new Set();
                this._subscriptionOptions = new Set();
                this._vendorOptions = new Map();
                this.getModel("subscriptionHistoryDetailsPackages").setData([]);
                this.getModel("subscriptionHistoryDetailsSubscriptions").setData([]);
                this.getModel("subscriptionHistoryDetailsVendors").setData([]);
                this.getModel("subscriptionHistoryDetailsUI").setProperty("/isSuperAdmin", bIsSuperAdmin);
                this._resetFilterControls();
                if (!bIsSuperAdmin && !sEmail) {
                    this._setRows([]);
                    return;
                }

                const aRows = await this._fetchSubscriptionHistory(bIsSuperAdmin ? "" : sEmail);
                this._aCachedRows = this._deduplicateBySubscriptionId(aRows);
                this._buildSubscriptionOptions(this._aCachedRows);
                this._buildPackageOptions(this._aCachedRows);
                this._buildVendorOptions(this._aCachedRows);
                this._applyLocalFilters();
            } catch (err) {
                MessageToast.show(err.message || err.responseText || this._text("subscriptionHistoryLoadFailed"));
                this._setRows([]);
            } finally {
                this.closeBusyDialog();
            }
        },

        _fetchSubscriptionHistory: async function (sEmail) {
            const oFilter = sEmail ? { VendorEmail: sEmail } : {};
            const oResponse = await this.ajaxReadWithJQuery("SubscriptionHistory", oFilter, false);

            if (oResponse?.success === false || oResponse?.error) {
                throw new Error(this._text("subscriptionHistoryLoadFailed"));
            }

            return this._extractRows(oResponse);
        },

        _extractRows: function (oResponse) {
            if (Array.isArray(oResponse?.data)) {
                return oResponse.data;
            }
            return Array.isArray(oResponse) ? oResponse : [];
        },

        _deduplicateBySubscriptionId: function (aRows) {
            const oLatestById = new Map();

            (aRows || []).forEach(function (oRow, iIndex) {
                const sId = String(oRow.SubscriptionID || "").trim();
                const sKey = sId || "__row_" + iIndex;
                const iTime = this._toTimestamp(oRow.DateTime);
                const oExisting = oLatestById.get(sKey);

                if (!oExisting || iTime > oExisting._sortTime) {
                    oLatestById.set(sKey, {
                        ...oRow,
                        DateTimeSort: iTime,
                        _sortTime: iTime
                    });
                }
            }, this);

            return Array.from(oLatestById.values())
                .sort(function (a, b) {
                    return b._sortTime - a._sortTime;
                })
                .map(function (oRow) {
                    const oCopy = { ...oRow };
                    delete oCopy._sortTime;
                    return oCopy;
                });
        },

        _toTimestamp: function (vDateTime) {
            if (!vDateTime) {
                return 0;
            }
            const dDate = new Date(vDateTime);
            return isNaN(dDate.getTime()) ? 0 : dDate.getTime();
        },

        _setRows: function (aRows) {
            const oModel = this.getModel("subscriptionHistoryDetails");
            oModel.setSizeLimit(Math.max(100, aRows.length));
            oModel.setProperty("/items", aRows);
            oModel.setProperty("/count", aRows.length);
        },

        _resetFilterControls: function () {
            this._clearTextFilters();
            this._setDefaultDates();
        },

        _clearTextFilters: function () {
            ["SHD_vendorFilter", "SHD_subscriptionIdFilter", "SHD_packageFilter", "SHD_statusFilter"].forEach(function (sId) {
                const oControl = this.byId(sId);
                if (!oControl) {
                    return;
                }
                if (oControl.setSelectedKey) {
                    oControl.setSelectedKey("");
                }
                if (oControl.setValue) {
                    oControl.setValue("");
                }
            }, this);
        },

        _setDefaultDates: function () {
            const oRange = this.byId("SHD_dateRange");
            if (!oRange) {
                return;
            }
            const dToday = new Date();
            const dFirstDay = new Date(dToday.getFullYear(), dToday.getMonth(), 1);
            const dLastDay = new Date(dToday.getFullYear(), dToday.getMonth() + 1, 0);
            oRange.setDateValue(dFirstDay);
            oRange.setSecondDateValue(dLastDay);
        },

        _toggleDateRange: function () {
            const oRange = this.byId("SHD_dateRange");
            if (!oRange) {
                return;
            }
            if (oRange.getDateValue() || oRange.getSecondDateValue() || oRange.getValue()) {
                oRange.setDateValue(null);
                oRange.setSecondDateValue(null);
                oRange.setValue("");
            } else {
                this._setDefaultDates();
            }
        },

        _getFilterCriteria: function () {
            const oVendor = this.byId("SHD_vendorFilter");
            const oSubscriptionId = this.byId("SHD_subscriptionIdFilter");
            const oPackage = this.byId("SHD_packageFilter");
            const oStatus = this.byId("SHD_statusFilter");
            const oRange = this.byId("SHD_dateRange");

            const sVendorKey = oVendor ? String(oVendor.getSelectedKey() || "").trim() : "";
            const sVendorValue = oVendor ? String(oVendor.getValue() || "").trim() : "";
            const sSubKey = oSubscriptionId ? String(oSubscriptionId.getSelectedKey() || "").trim() : "";
            const sSubValue = oSubscriptionId ? String(oSubscriptionId.getValue() || "").trim() : "";
            const sPackageKey = oPackage ? String(oPackage.getSelectedKey() || "").trim() : "";
            const sPackageValue = oPackage ? String(oPackage.getValue() || "").trim() : "";

            const dFrom = oRange ? oRange.getDateValue() : null;
            const dTo = oRange ? oRange.getSecondDateValue() : null;
            const dStart = dFrom ? new Date(dFrom) : null;
            const dEnd = dTo ? new Date(dTo) : null;
            if (dStart) {
                dStart.setHours(0, 0, 0, 0);
            }
            if (dEnd) {
                dEnd.setHours(23, 59, 59, 999);
            }

            return {
                VendorKey: sVendorKey,
                VendorText: sVendorKey ? "" : sVendorValue,
                SubscriptionID: sSubKey || sSubValue,
                PackageKey: sPackageKey,
                PackageText: sPackageKey ? "" : sPackageValue,
                Status: oStatus ? String(oStatus.getSelectedKey() || "").trim() : "",
                StartDate: dStart,
                EndDate: dEnd
            };
        },

        _toDayTimestamp: function (vDateTime) {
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
            return new Date(Number(oParts.year), Number(oParts.month) - 1, Number(oParts.day)).getTime();
        },

        _matchesCriteria: function (oRow, oCriteria) {
            if (oCriteria.VendorKey || oCriteria.VendorText) {
                const sEmail = String(oRow.VendorEmail || "").trim();
                const sName = String(oRow.VendorName || "").trim();
                const sGroup = sEmail && sName ? sEmail + " (" + sName + ")" : (sEmail || sName);
                if (oCriteria.VendorKey) {
                    if (sEmail.toLowerCase() !== oCriteria.VendorKey.toLowerCase()) {
                        return false;
                    }
                } else {
                    const sSearch = oCriteria.VendorText.toLowerCase();
                    if (sGroup.toLowerCase().indexOf(sSearch) === -1) {
                        return false;
                    }
                }
            }
            if (oCriteria.SubscriptionID) {
                if (String(oRow.SubscriptionID || "").toLowerCase().indexOf(oCriteria.SubscriptionID.toLowerCase()) === -1) {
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
                const iDay = this._toDayTimestamp(oRow.DateTime);
                if (iDay === null) {
                    return false;
                }
                if (oCriteria.StartDate && iDay < oCriteria.StartDate.getTime()) {
                    return false;
                }
                if (oCriteria.EndDate && iDay > oCriteria.EndDate.getTime()) {
                    return false;
                }
            }
            return true;
        },

        _buildSubscriptionOptions: function (aRows) {
            (aRows || []).forEach(function (oRow) {
                const sSubscriptionId = String(oRow.SubscriptionID || "").trim();
                if (sSubscriptionId) {
                    this._subscriptionOptions.add(sSubscriptionId);
                }
            }, this);

            this.getModel("subscriptionHistoryDetailsSubscriptions").setData(
                Array.from(this._subscriptionOptions).sort().map(function (SubscriptionID) {
                    return { SubscriptionID: SubscriptionID };
                })
            );

            const oSubscriptionCombo = this.byId("SHD_subscriptionIdFilter");
            if (oSubscriptionCombo) {
                oSubscriptionCombo.setSelectedKey("");
                oSubscriptionCombo.setFilterFunction(function (sTerm, oItem) {
                    const sSearch = String(sTerm || "").toLowerCase();
                    const sText = String(oItem.getText() || "").toLowerCase();
                    return sText.indexOf(sSearch) > -1;
                });
            }
        },

        _buildPackageOptions: function (aRows) {
            (aRows || []).forEach(function (oRow) {
                const sPackage = String(oRow.PackageName || "").trim();
                if (sPackage) {
                    this._packageOptions.add(sPackage);
                }
            }, this);

            this.getModel("subscriptionHistoryDetailsPackages").setData(
                Array.from(this._packageOptions).sort().map(function (PackageName) {
                    return { PackageName: PackageName };
                })
            );
        },

        _buildVendorOptions: function (aRows) {
            (aRows || []).forEach(function (oRow) {
                const sEmail = String(oRow.VendorEmail || "").trim();
                const sName = String(oRow.VendorName || "").trim();
                if (!sEmail && !sName) {
                    return;
                }
                const sKey = sEmail || sName;
                if (!this._vendorOptions.has(sKey)) {
                    this._vendorOptions.set(sKey, {
                        VendorEmail: sEmail,
                        VendorName: sName
                    });
                }
            }, this);

            const aVendors = Array.from(this._vendorOptions.values()).sort(function (a, b) {
                return String(a.VendorEmail || a.VendorName || "").localeCompare(String(b.VendorEmail || b.VendorName || ""));
            });
            this.getModel("subscriptionHistoryDetailsVendors").setData(aVendors);

            const oVendorCombo = this.byId("SHD_vendorFilter");
            if (oVendorCombo) {
                oVendorCombo.setFilterFunction(function (sTerm, oItem) {
                    const sSearch = String(sTerm || "").toLowerCase();
                    const sText = String(oItem.getText() || "").toLowerCase();
                    const sAdditional = String(oItem.getAdditionalText() || "").toLowerCase();
                    return sText.indexOf(sSearch) > -1 || sAdditional.indexOf(sSearch) > -1;
                });
            }
        },

        _applyLocalFilters: function () {
            const oCriteria = this._getFilterCriteria();
            const aFiltered = this._aCachedRows.filter(function (oRow) {
                return this._matchesCriteria(oRow, oCriteria);
            }, this);
            this._setRows(aFiltered);
        },

        onFilterChange: function () {
            this._applyLocalFilters();
        },

        onClearFilters: function () {
            this._clearTextFilters();
            this._toggleDateRange();
            this._applyLocalFilters();
        },

        onDownloadSubscriptionHistory: function () {
            const aRows = this.getModel("subscriptionHistoryDetails").getProperty("/items") || [];
            if (!aRows.length) {
                MessageToast.show(this._text("noSubscriptionHistoryFound"));
                return;
            }
            const aColumns = [
                { label: this._text("subscriptionID"), property: "SubscriptionID", type: "string" },
                { label: this._text("currentPackageName"), property: "PackageName", type: "string" },
                { label: this._text("DateTime"), property: "DateTimeDisplay", type: "string" },
                { label: this._text("latestComment"), property: "Comment", type: "string" },
                { label: this._text("latestStatus"), property: "Status", type: "string" }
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
                fileName: "Subscriptions_History_Details.xlsx",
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

        onPressSubscriptionRow: function (oEvent) {
            const oSource = oEvent.getSource();
            const oContext = oSource && oSource.getBindingContext("subscriptionHistoryDetails");
            if (!oContext) {
                return;
            }

            const oRow = oContext.getObject() || {};
            const sSubscriptionId = String(oRow.SubscriptionID || "").trim();
            if (!sSubscriptionId) {
                return;
            }

            this.getRouter().navTo("RouteSubscriptionHistoryRecord", {
                SubscriptionID: encodeURIComponent(btoa(sSubscriptionId))
            });
        },

        _text: function (sKey, aArgs) {
            return this.getModel("i18n").getResourceBundle().getText(sKey, aArgs);
        },

        onNavBack: function () {
            var oComponent = this.getOwnerComponent();
            var oReturnModel = oComponent.getModel("SubscriptionHistoryReturnModel");
            var oReturnTarget = oReturnModel && oReturnModel.getData();

            if (oReturnTarget) {
                this.getRouter().navTo("RouteSubscription", {
                    sPath: oReturnTarget.sPath,
                    from: oReturnTarget.from
                });
                oComponent.setModel(null, "SubscriptionHistoryReturnModel");
                return;
            }

            this.getRouter().navTo("TilePage");
        },

        onHome: function () {
            this.CommonLogoutFunction();
        }
    });
});
