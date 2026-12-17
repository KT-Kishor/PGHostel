
sap.ui.define([
    "./BaseController",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/FilterType",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "../utils/validation",
    "sap/ui/core/format/NumberFormat" // The shared amount formatters use the UI5 namespace.
], function (BaseController, JSONModel, Filter, FilterOperator, FilterType, MessageBox, MessageToast, validation) {
    "use strict";

    const DISCOUNT_TYPES = { 
        None: "packageDiscountNone",
        Percentage: "percentage",
        Flat: "packageDiscountFlat"
    };
    const PACKAGE_TIERS = Array.from({ length: 10 }, (_, i) => ({ key: `Package${i + 1}` }));

    return BaseController.extend("sap.ui.com.project1.controller.ManagePackages", {
        onInit: function () {
            this.setModel(new JSONModel({ items: [], names: [], count: 0 }), "packages");
            this.setModel(new JSONModel(), "packageForm");
            this.setModel(new JSONModel(), "packagePreview");
            this.getRouter().getRoute("RouteManagePackages").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: async function () {
            try {
                await this._withPackageBusyDialog(async () => {
                    this.getModel("packages").setProperty("/items", []);
                    this.getModel("packages").setProperty("/names", []);
                    this.onClearPackageFilters();

                    if (!(await this.commonLoginFunction("ManagePackages"))) {
                        return;
                    }

                    const sRole = this.getModel("LoginModel").getProperty("/Role");
                    if (sRole !== "SuperAdmin") {
                        this.getRouter().navTo(sRole === "Customer" ? "RouteHostel" : "TilePage", {}, true);
                        return;
                    }
                    await this._loadPackages();
                });
            } catch {
                MessageToast.show(this._text("packageLoadFailed"));
            }
        },

        _withPackageBusyDialog: async function (fnAction) {
            if (this._bPackageBusy) {
                return;
            }
            this._bPackageBusy = true;
            try {
                this.getBusyDialog();
                // The shared helper opens its fragment asynchronously.
                await this._pBusyDialog?.catch(oError => console.warn("Busy dialog could not be shown:", oError));
                return await fnAction();
            } finally {
                this._bPackageBusy = false;
                this.closeBusyDialog();
            }
        },

        _loadPackages: async function () {
            this.byId("packagesTable").removeSelections(true);
            try {
                const oResponse = await this.ajaxReadWithJQuery("Package", {}, false);
                if (oResponse?.success === false || !Array.isArray(oResponse?.data)) {
                    throw new Error("Invalid package list response");
                }

                const oModel = this.getModel("packages");
                oModel.setSizeLimit(Math.max(100, oResponse.data.length));
                oModel.setProperty("/items", oResponse.data.map(({
                    CreatedBy: _createdBy, RoleName: _roleName, Features: _features, ...oPackage
                }) => ({
                    ...oPackage,
                    PackagePriority: String(oPackage.PackagePriority ?? "").trim() ? Number(oPackage.PackagePriority) : null,
                    IsActive: Number(oPackage.IsActive) === 1,
                    IsFreeTrialAvailable: Number(oPackage.IsFreeTrialAvailable) === 1
                })));
                const aNames = [...new Set(oResponse.data.map(oPackage => oPackage.PackageName).filter(Boolean))];
                oModel.setProperty("/names", aNames.map(PackageName => ({ PackageName })));
            } catch {
                MessageToast.show(this._text("packageLoadFailed"));
            }
        },

        _readPackageRecords: async function () {
            const oResponse = await this.ajaxReadWithJQuery("Package", {}, false);
            if (oResponse?.success === false || oResponse?.error || !Array.isArray(oResponse?.data)) {
                throw new Error("Invalid package list response");
            }
            return oResponse.data;
        },

        _readPackageActivationOptions: async function (sPackageID) {
            const aPackages = await this._readPackageRecords();
            return {
                availableTiers: this._getAvailablePackageTiers(aPackages),
                availablePriorities: this._getAvailablePackagePriorities(aPackages, sPackageID)
            };
        },

        _getAvailablePackageTiers: function (aPackages) {
            const oUsedTiers = new Set(aPackages.map(oPackage => String(oPackage.PreferredPackage ?? "").trim()));
            return PACKAGE_TIERS.filter(oTier => !oUsedTiers.has(oTier.key));
        },

        _getAvailablePackagePriorities: function (aPackages, sPackageID) {
            const oUsedPriorities = new Set(aPackages
                .filter(oPackage => !sPackageID || oPackage.PackageID !== sPackageID)
                .map(oPackage => Number(oPackage.PackagePriority)));
            return Array.from({ length: 10 }, (_, i) => i + 1)
                .filter(iPriority => !oUsedPriorities.has(iPriority))
                .map(iPriority => ({ key: String(iPriority) }));
        },

        _readPackageFeatures: async function (sPreferredPackage) {
            const oResponse = await this.ajaxReadWithJQuery("PackageComparison", {
                Package: sPreferredPackage
            }, false);
            if (oResponse?.success === false || !Array.isArray(oResponse?.data)) {
                throw new Error("Invalid feature comparison response");
            }
            return oResponse.data.map((oFeature, iIndex) => ({
                FeatureID: oFeature.FeatureID,
                Application: oFeature.Application,
                Enabled: Number(oFeature[sPreferredPackage]) === 1,
                Column: iIndex < 11 ? "Left" : "Right"
            }));
        },

        onManagePackageFeatures: function () {
            const aSelected = this._getSelectedPackages();
            if (aSelected.length !== 1) {
                MessageToast.show(this._text("packageSelectOne"));
                return;
            }
            return this._openPackageFeaturesDialog(aSelected[0], false);
        },

        _openPackageFeaturesDialog: async function (oPackage, bActivating) {
            const sPreferredPackage = bActivating ? "" : String(oPackage.PreferredPackage ?? "").trim();
            if (!bActivating && !PACKAGE_TIERS.some(oTier => oTier.key === sPreferredPackage)) {
                const sMessage = Number(oPackage.IsActive) === 0 ? "packageActivateBeforeFeatureEdit" : "packageFeatureTierRequired";
                MessageToast.show(this._text(sMessage));
                return;
            }

            try {
                const oComparison = await this._withPackageBusyDialog(async () => ({
                    package: { ...oPackage, PreferredPackage: sPreferredPackage },
                    activating: bActivating,
                    ...(bActivating
                        ? await this._readPackageActivationOptions(oPackage.PackageID)
                        : { availableTiers: [], availablePriorities: [] }),
                    selectedTier: "",
                    selectedPriority: "",
                    features: bActivating ? [] : await this._readPackageFeatures(sPreferredPackage)
                }));
                if (oComparison) {
                    this.setModel(new JSONModel(oComparison), "packageFeatureComparison");
                    this.byId("packageFeatureComparisonDialog").open();
                }
            } catch {
                MessageToast.show(this._text(bActivating ? "packageLoadFailed" : "packageFeatureLoadFailed"));
            }
        },

        onPackageFeatureTierChange: async function (oEvent) {
            const oModel = this.getModel("packageFeatureComparison");
            if (this._bPackageBusy || !oModel?.getProperty("/activating")) {
                return;
            }
            const sPreferredPackage = oEvent.getParameter("selectedItem")?.getKey();
            oModel.setProperty("/package/PreferredPackage", "");
            oModel.setProperty("/features", []);
            if (!oModel.getProperty("/availableTiers").some(oTier => oTier.key === sPreferredPackage)) {
                return;
            }

            try {
                const aFeatures = await this._withPackageBusyDialog(() => this._readPackageFeatures(sPreferredPackage));
                if (!aFeatures.length) {
                    throw new Error("No features returned for the selected package");
                }
                oModel.setProperty("/selectedTier", sPreferredPackage);
                oModel.setProperty("/features", aFeatures);
                oModel.setProperty("/package/PreferredPackage", sPreferredPackage);
            } catch {
                oModel.setProperty("/selectedTier", "");
                MessageToast.show(this._text("packageFeatureLoadFailed"));
            }
        },

        onSavePackageFeatures: function () {
            if (this._bPackageBusy) {
                return;
            }
            const oModel = this.getModel("packageFeatureComparison");
            const oComparison = oModel?.getData();
            if (!oComparison?.package || !oComparison.features?.length) {
                return;
            }
            const bActivating = oComparison.activating;
            const { PackageID: sPackageID, PackageName: sPackageName, PreferredPackage: sPreferredPackage } = oComparison.package;
            if (!sPackageID) {
                MessageToast.show(this._text("packageMissingRecord"));
                return;
            }
            const aData = oComparison.features.map(oFeature => ({
                FeatureID: Number(oFeature.FeatureID),
                Value: oFeature.Enabled ? 1 : 0
            }));
            if (!PACKAGE_TIERS.some(oTier => oTier.key === sPreferredPackage) ||
                (bActivating && oComparison.selectedTier !== sPreferredPackage) ||
                aData.some(({ FeatureID }) => !Number.isSafeInteger(FeatureID) || FeatureID <= 0)) {
                MessageToast.show(this._text(bActivating ? "packageActivateFailed" : "packageFeatureSaveFailed"));
                return;
            }
            const sPriority = oComparison.selectedPriority;
            if (bActivating && !oComparison.availablePriorities.some(oPriority => oPriority.key === sPriority)) {
                MessageToast.show(this._text("packagePriorityValidation"));
                return;
            }
            const iPriority = Number(sPriority);
            const sFeatures = oComparison.features
                .filter(oFeature => oFeature.Enabled)
                .map(oFeature => String(oFeature.Application ?? "").trim())
                .filter(Boolean)
                .join(",");

            const sConfirmKey = bActivating ? "packageActivateConfirm" : "packageFeatureSaveConfirm";
            MessageBox.confirm(this._text(sConfirmKey, [sPackageName, sPreferredPackage, iPriority]), {
                actions: [MessageBox.Action.OK, MessageBox.Action.CANCEL],
                emphasizedAction: MessageBox.Action.CANCEL,
                initialFocus: MessageBox.Action.CANCEL,
                styleClass: "myUnifiedBtn",
                onClose: async (sAction) => {
                    this.onPackageDialogClosed();
                    if (sAction !== MessageBox.Action.OK || this._bPackageBusy) {
                        return;
                    }
                    let sFailureKey = bActivating ? "packageActivateFailed" : "packageFeatureSaveFailed";
                    let sResultKey = bActivating ? "packageActivated" : "packageFeatureSaved";
                    try {
                        const bSaved = await this._withPackageBusyDialog(async () => {
                            if (bActivating) {
                                const { availableTiers, availablePriorities } = await this._readPackageActivationOptions(sPackageID);
                                const bTierAvailable = availableTiers.some(oTier => oTier.key === sPreferredPackage);
                                const bPriorityAvailable = availablePriorities.some(oPriority => oPriority.key === sPriority);
                                if (!bTierAvailable || !bPriorityAvailable) {
                                    if (!bTierAvailable) {
                                        oModel.setProperty("/package/PreferredPackage", "");
                                        oModel.setProperty("/features", []);
                                        oModel.setProperty("/selectedTier", "");
                                    }
                                    if (!bPriorityAvailable) {
                                        oModel.setProperty("/selectedPriority", "");
                                    }
                                    oModel.setProperty("/availableTiers", availableTiers);
                                    oModel.setProperty("/availablePriorities", availablePriorities);
                                    MessageToast.show(this._text(bTierAvailable ? "packagePriorityValidation" : "packageTierNoLongerAvailable"));
                                    return false;
                                }
                            }
                            const oPackageUpdate = await this.ajaxUpdateWithJQuery("Package", {
                                data: bActivating
                                    ? { IsActive: 1, PreferredPackage: sPreferredPackage, PackagePriority: iPriority, Features: sFeatures }
                                    : { Features: sFeatures },
                                filters: { PackageID: sPackageID }
                            });
                            if (oPackageUpdate?.success === false || oPackageUpdate?.error) {
                                throw new Error("Package update rejected");
                            }
                            sFailureKey = bActivating ? "packageActivatedFeaturesFailed" : "packageFeatureFlagsSaveFailed";
                            if (bActivating) {
                                oModel.setProperty("/package/IsActive", true);
                                oModel.setProperty("/package/PackagePriority", iPriority);
                                oModel.setProperty("/activating", false);
                            }
                            try {
                                const oResponse = await this.ajaxUpdateWithJQuery("PackageComparison", {
                                    Package: sPreferredPackage,
                                    data: aData
                                });
                                if (oResponse?.success === false || oResponse?.error) {
                                    throw new Error("Package feature update rejected");
                                }
                            } finally {
                                if (bActivating) {
                                    await this._loadPackages();
                                }
                            }
                            if (bActivating) {
                                try {
                                    oModel.setProperty("/features", await this._readPackageFeatures(sPreferredPackage));
                                } catch {
                                    sResultKey = "packageActivatedRefreshFailed";
                                }
                            }
                            return true;
                        });
                        if (bSaved) {
                            this.onClosePackageFeatures();
                            MessageToast.show(this._text(sResultKey));
                        }
                    } catch {
                        MessageToast.show(this._text(sFailureKey));
                    }
                }
            });
        },

        onClosePackageFeatures: function () {
            this.byId("packageFeatureComparisonDialog").close();
        },

        onFilterPackages: function () {
            const oNameFilter = this.byId("packageNameFilter");
            const sName = oNameFilter.getValue().trim();
            const sSelectedName = oNameFilter.getSelectedKey();
            const sFreeTrial = this.byId("packageFreeTrialFilter").getSelectedKey();
            const aFilters = [];

            if (sSelectedName) {
                aFilters.push(new Filter("PackageName", FilterOperator.EQ, sSelectedName));
            } else if (sName) {
                aFilters.push(new Filter("PackageName", FilterOperator.Contains, sName));
            }
            if (sFreeTrial) {
                aFilters.push(new Filter("IsFreeTrialAvailable", FilterOperator.EQ, sFreeTrial === "true"));
            }
            this.byId("packagesTable").getBinding("items").filter(aFilters, FilterType.Application);
        },

        onClearPackageFilters: function () {
            this.byId("packageNameFilter").setSelectedKey("").setValue("");
            this.byId("packageFreeTrialFilter").setSelectedKey("").setValue("");
            this.onFilterPackages();
        },

        onPackagesUpdated: function (oEvent) {
            this.getModel("packages").setProperty("/count", oEvent.getParameter("total"));
        },

        getStatusGroupHeader: function (oGroup) {
            return this.getStyledGroupHeader({ key: this._text(oGroup.key ? "Active" : "Inactive") });
        },

        onViewPackageText: function (oEvent) {
            const oPackage = oEvent.getSource().getBindingContext("packages")?.getObject();
            if (!oPackage?.Description) {
                return;
            }
            this.getModel("packagePreview").setData({
                title: this._text("description"),
                packageName: oPackage.PackageName,
                value: oPackage.Description
            });
            this.byId("packageTextDialog").open();
        },

        onClosePackageText: function () {
            this.byId("packageTextDialog").close();
        },

        onAddPackage: function () {
            return this._openPackageDialog();
        },

        onEditPackage: function () {
            const aSelected = this._getSelectedPackages();
            if (aSelected.length !== 1) {
                MessageToast.show(this._text("packageSelectOne"));
                return;
            }
            const oPackage = aSelected[0];
            if (!oPackage.PackageID) {
                MessageToast.show(this._text("packageMissingRecord"));
                return;
            }
            if (Number(oPackage.IsActive) !== 1) {
                MessageToast.show(this._text("packageActivateBeforeEdit"));
                return;
            }
            return this._openPackageDialog(oPackage);
        },

        _showPackageCreationLimit: function () {
            MessageBox.warning(this._text("packageCreationLimitReached", [PACKAGE_TIERS.length]), {
                styleClass: "myUnifiedBtn",
                onClose: () => this.onPackageDialogClosed()
            });
        },

        _openPackageDialog: async function ({ PackageID, IsActive: _isActive, ...oValues } = {}) {
            if (this._bPackageBusy) {
                return;
            }
            const aPackages = this.getModel("packages").getProperty("/items");
            if (!PackageID && aPackages.length >= PACKAGE_TIERS.length) {
                this._showPackageCreationLimit();
                return;
            }
            try {
                if (!this._oPackageDialog) {
                    this._oPackageDialog = await this._withPackageBusyDialog(() =>
                        this.loadFragment({ name: "sap.ui.com.project1.fragment.ManagePackages" })
                    );
                    const oView = this.getView();
                    this._FragmentDatePickersReadOnly([
                        oView.createId("DiscountValidFrom"),
                        oView.createId("DiscountValidTo")
                    ]);
                }
                this._oPackageDialog.findAggregatedObjects(true, oControl => oControl.isA("sap.m.InputBase"))
                    .forEach(oField => oField.setValueState("None"));
                ["PackagePriority", "PreferredPackage", "IsFreeTrialAvailable", "DiscountType"].forEach(sField => {
                    this.byId(sField).setSelectedKey("").setValue("");
                });
                this._sEditingPackageID = PackageID;
                const bEditing = Boolean(PackageID);
                const sPreferredPackage = String(oValues.PreferredPackage ?? "").trim();
                const aPreferredTiers = bEditing
                    ? (sPreferredPackage ? [{ key: sPreferredPackage }] : [])
                    : this._getAvailablePackageTiers(aPackages);
                const aAvailablePriorities = this._getAvailablePackagePriorities(aPackages, PackageID);
                const sPriority = bEditing ? String(Number(oValues.PackagePriority)) : "";
                this.getModel("packageForm").setData({
                    PackageName: "",
                    Description: "",
                    Price: "",
                    DurationDays: "",
                    FreeTrialDays: "",
                    DiscountValue: "",
                    ...oValues,
                    PackagePriority: aAvailablePriorities.some(oPriority => oPriority.key === sPriority) ? sPriority : "",
                    availablePriorities: aAvailablePriorities,
                    preferredTiers: aPreferredTiers,
                    PreferredPackage: sPreferredPackage,
                    IsFreeTrialAvailable: bEditing ? (oValues.IsFreeTrialAvailable === true ? "1" : "0") : "",
                    DiscountType: bEditing ? (oValues.DiscountType || "None") : "",
                    DiscountValidFrom: String(oValues.DiscountValidFrom ?? "").slice(0, 10),
                    DiscountValidTo: String(oValues.DiscountValidTo ?? "").slice(0, 10),
                    editing: bEditing
                });
                this._syncPackageDependentFields();
                this._oPackageDialog.open();
            } catch {
                MessageToast.show(this._text("packageFormOpenFailed"));
            }
        },

        onPackageDropdownChange: function (oEvent) {
            const oField = oEvent.getSource();
            if (oField === this.byId("IsFreeTrialAvailable") || oField === this.byId("DiscountType")) {
                this._syncPackageDependentFields();
                if (oField === this.byId("DiscountType")) {
                    this.byId("DiscountValue").setValueState("None");
                }
            }
            this._validatePackageComboBox(oField);
        },

        _syncPackageDependentFields: function () {
            if (this.byId("IsFreeTrialAvailable").getSelectedKey() !== "1") {
                this._clearPackageFields("FreeTrialDays");
            }
            if (!["Percentage", "Flat"].includes(this.byId("DiscountType").getSelectedKey())) {
                this._clearPackageFields("DiscountValue", "DiscountValidFrom", "DiscountValidTo");
            }
        },

        _clearPackageFields: function (...aFields) {
            const oModel = this.getModel("packageForm");
            aFields.forEach(sField => {
                const oField = this.byId(sField);
                oField.setValue("");
                oField.setValueState("None");
                if (oModel.getProperty(`/${sField}`) !== "") {
                    oModel.setProperty(`/${sField}`, "");
                }
            });
        },

        onPackageTextLiveChange: function (oEvent) {
            this._validatePackageText(oEvent.getSource());
        },

        onPackageDaysLiveChange: function (oEvent) {
            validation.onPositiveIntegerInputLiveChange(oEvent);
            this._validatePackageDays(oEvent.getSource());
        },

        onPackageAmountLiveChange: function (oEvent) {
            const oField = oEvent.getSource();
            if (oField === this.byId("DiscountValue")) {
                const sValue = oEvent.getParameter("value");
                if (!/^\d*(?:\.\d*)?$/.test(sValue)) {
                    oField.setValue(oField.getProperty("value"));
                    return;
                }
                oField.setValue(sValue);
                this._validatePackageAmount(oField, this.byId("DiscountType").getSelectedKey());
                return;
            }
            this._validatePackageAmount(oField);
        },

        _validatePackageComboBox: function (oComboBox) {
            if (!validation._LCstrictValidationComboBox(oComboBox, "ID")) {
                return false;
            }
            const sValue = oComboBox.getValue();
            const oItem = oComboBox.getItems().find(oOption => oOption.getText() === sValue || oOption.getKey() === sValue);
            oComboBox.setSelectedItem(oItem);
            return true;
        },

        _setPackageFieldValidity: function (oField, bValid, sMessage) {
            oField.setValueState(bValid ? "None" : "Error");
            if (!bValid) {
                oField.setValueStateText(this._text(sMessage));
            }
            return bValid;
        },

        _isPackageLengthValid: function (oField) {
            const iMaxLength = oField.getMaxLength();
            return !iMaxLength || oField.getValue().length <= iMaxLength;
        },

        _validatePackageText: function (oField) {
            const sMessage = oField === this.byId("PackageName") ? "packageNameValidation" : "packageDescriptionValidation";
            const bValid = validation._LCvalidateAddress(oField) && this._isPackageLengthValid(oField);
            return this._setPackageFieldValidity(oField, bValid, sMessage);
        },

        _validatePackageDays: function (oField) {
            const sMessage = oField === this.byId("DurationDays") ? "packageDurationValidation" : "packageFreeTrialDaysValidation";
            const bValid = validation.validatePositiveIntegerInput(oField) && this._isPackageLengthValid(oField);
            return this._setPackageFieldValidity(oField, bValid, sMessage);
        },

        _validatePackageAmount: function (oField, sDiscountType = "") {
            const sMessage = sDiscountType === "Percentage" ? "packagePercentageDiscountValidation" :
                sDiscountType === "Flat" ? "packageFlatDiscountValidation" : "packageNonNegativePrice";
            if (!this._isPackageLengthValid(oField) || (sDiscountType && !/^\d*\.?\d+$/.test(oField.getValue())) ||
                (sDiscountType !== "Percentage" && !validation.onNumber(oField, "ID"))) {
                return this._setPackageFieldValidity(oField, false, sMessage);
            }
            const nValue = Number(oField.getValue());
            const bInRange = sDiscountType === "Percentage" ? nValue > 0 && nValue <= 100 :
                sDiscountType === "Flat" ? nValue > 0 && nValue < Number(this.byId("Price").getValue()) : nValue >= 0;
            return this._setPackageFieldValidity(oField, Number.isFinite(nValue) && bInRange, sMessage);
        },

        onSavePackage: async function () {
            if (this._bPackageBusy) {
                return;
            }
            const oData = this._getValidatedPackageData();
            if (!oData) {
                return;
            }

            const sPackageID = this._sEditingPackageID;
            try {
                const sResult = await this._withPackageBusyDialog(async () => {
                    const aPackages = await this._readPackageRecords();
                    if (sPackageID && aPackages.some(oPackage => oPackage.PackageID === sPackageID && Number(oPackage.IsActive) !== 1)) {
                        return "packageActivateBeforeEdit";
                    }
                    if (!sPackageID && aPackages.length >= PACKAGE_TIERS.length) {
                        return "packageCreationLimitReached";
                    }
                    const aAvailablePriorities = this._getAvailablePackagePriorities(aPackages, sPackageID);
                    if (!aAvailablePriorities.some(oPriority => oPriority.key === String(oData.PackagePriority))) {
                        this.getModel("packageForm").setProperty("/availablePriorities", aAvailablePriorities);
                        return "packagePriorityValidation";
                    }
                    if (!sPackageID) {
                        const aPreferredTiers = this._getAvailablePackageTiers(aPackages);
                        if (!aPreferredTiers.some(oTier => oTier.key === oData.PreferredPackage)) {
                            this.getModel("packageForm").setProperty("/preferredTiers", aPreferredTiers);
                            return "packageTierNoLongerAvailable";
                        }
                    }
                    const oResponse = sPackageID
                        ? await this.ajaxUpdateWithJQuery("Package", { data: oData, filters: { PackageID: sPackageID } })
                        : await this.ajaxCreateWithJQuery("Package", { data: { ...oData, IsActive: 1 } });
                    if (oResponse?.success === false || oResponse?.error) {
                        throw new Error("Package save rejected");
                    }

                    this._oPackageDialog.close();
                    MessageToast.show(this._text("packageSaved"));
                    await this._loadPackages();
                    return sPackageID ? undefined : "packageCreatedFeatureReminder";
                });
                if (sResult === "packageCreatedFeatureReminder") {
                    MessageBox.information(this._text(sResult, [this._text("packageFeaturesButton")]), {
                        styleClass: "myUnifiedBtn",
                        onClose: () => this.onPackageDialogClosed()
                    });
                } else if (sResult === "packageCreationLimitReached") {
                    this._showPackageCreationLimit();
                } else if (sResult === "packageActivateBeforeEdit") {
                    MessageToast.show(this._text(sResult));
                } else if (sResult === "packagePriorityValidation") {
                    this.byId("PackagePriority").setSelectedKey("").setValue("").setValueState("Error").focus();
                    MessageToast.show(this._text("packageValidationFailed"));
                } else if (sResult === "packageTierNoLongerAvailable") {
                    this.byId("PreferredPackage").setSelectedKey("").setValue("").setValueState("Error").focus();
                    MessageToast.show(this._text(sResult));
                }
            } catch {
                MessageToast.show(this._text("packageSaveFailed"));
            }
        },

        _getValidatedPackageData: function () {
            const bEditing = Boolean(this._sEditingPackageID);
            const fnValue = sField => this.byId(sField).getValue();
            const fnKey = sField => this.byId(sField).getSelectedKey();
            const fnHasDiscount = () => ["Percentage", "Flat"].includes(fnKey("DiscountType"));
            const fnIsDate = sDate => /^\d{4}-\d{2}-\d{2}$/.test(sDate) &&
                new Date(`${sDate}T00:00:00Z`).toJSON()?.slice(0, 10) === sDate;
            const fnValidateDate = (oField, sMessage) => this._setPackageFieldValidity(oField, fnIsDate(oField.getValue()), sMessage);
            const fnValidateComboBox = oField => this._validatePackageComboBox(oField);

            const aChecks = [
                ["PackageName", oField => this._validatePackageText(oField)],
                ["Description", oField => this._validatePackageText(oField)],
                ["Price", oField => this._validatePackageAmount(oField)],
                ["DurationDays", oField => this._validatePackageDays(oField)],
                ["PackagePriority", fnValidateComboBox],
                ["PreferredPackage", oField => bEditing || fnValidateComboBox(oField)],
                ["IsFreeTrialAvailable", fnValidateComboBox],
                ["FreeTrialDays", oField => fnKey("IsFreeTrialAvailable") !== "1" || this._validatePackageDays(oField)],
                ["DiscountType", fnValidateComboBox],
                ["DiscountValue", oField => !fnHasDiscount() || this._validatePackageAmount(oField, fnKey("DiscountType"))],
                ["DiscountValidFrom", oField => !fnHasDiscount() || fnValidateDate(oField, "packageDiscountStartDateValidation")],
                ["DiscountValidTo", oField => {
                    if (!fnHasDiscount()) {
                        return true;
                    }
                    if (!fnValidateDate(oField, "packageDiscountEndDateValidation")) {
                        return false;
                    }
                    const sStart = fnValue("DiscountValidFrom");
                    const sEnd = oField.getValue();
                    return this._setPackageFieldValidity(oField, !sStart || !sEnd || sStart <= sEnd, "packageDateRangeValidation");
                }]
            ];
            for (const [sField, fnValidate] of aChecks) {
                const oField = this.byId(sField);
                if (!fnValidate(oField)) {
                    oField.focus();
                    MessageToast.show(this._text("packageValidationFailed"));
                    return null;
                }
            }

            const bFreeTrial = fnKey("IsFreeTrialAvailable") === "1";
            return {
                PackageName: fnValue("PackageName").trim(),
                Description: fnValue("Description").trim(),
                Price: Number(fnValue("Price")),
                DurationDays: Number(fnValue("DurationDays")),
                PackagePriority: Number(fnKey("PackagePriority")),
                ...(!bEditing && { PreferredPackage: fnKey("PreferredPackage") }),
                IsFreeTrialAvailable: bFreeTrial ? 1 : 0,
                FreeTrialDays: bFreeTrial ? Number(fnValue("FreeTrialDays")) : 0,
                DiscountType: fnKey("DiscountType"),
                DiscountValue: fnHasDiscount() ? Number(fnValue("DiscountValue")) : 0,
                DiscountValidFrom: fnValue("DiscountValidFrom") || null,
                DiscountValidTo: fnValue("DiscountValidTo") || null
            };
        },

        onCancelPackage: function () {
            this._oPackageDialog.close();
        },

        onPackageDialogClosed: function () {
            this.byId("packagesTable")?.removeSelections(true);
        },

        onInactivatePackage: function () {
            if (this._bPackageBusy) {
                return;
            }
            const aSelected = this._getSelectedPackages();
            if (aSelected.length !== 1) {
                MessageToast.show(this._text("packageSelectOne"));
                return;
            }
            const oPackage = aSelected[0];
            const { PackageID: sPackageID, PackageName: sPackageName, PreferredPackage } = oPackage;
            if (!sPackageID) {
                MessageToast.show(this._text("packageMissingRecord"));
                return;
            }
            if (Number(oPackage.IsActive) === 0) {
                return this._openPackageFeaturesDialog(oPackage, true);
            }

            const sPreferredPackage = String(PreferredPackage ?? "").trim();
            if (!PACKAGE_TIERS.some(oTier => oTier.key === sPreferredPackage)) {
                MessageToast.show(this._text("packageFeatureTierRequired"));
                return;
            }
            MessageBox.confirm(this._text("packageInactivateTierConfirm", [sPackageName, sPreferredPackage]), {
                actions: [MessageBox.Action.OK, MessageBox.Action.CANCEL],
                emphasizedAction: MessageBox.Action.CANCEL,
                initialFocus: MessageBox.Action.CANCEL,
                styleClass: "myUnifiedBtn",
                onClose: async (sAction) => {
                    this.onPackageDialogClosed();
                    if (sAction !== MessageBox.Action.OK || this._bPackageBusy) {
                        return;
                    }
                    try {
                        await this._withPackageBusyDialog(async () => {
                            const oFeatures = await this.ajaxReadWithJQuery("PackageComparison", {
                                Package: sPreferredPackage
                            }, false);
                            if (oFeatures?.success === false || oFeatures?.error || !Array.isArray(oFeatures?.data) || !oFeatures.data.length) {
                                throw new Error("Invalid feature comparison response");
                            }
                            const aFeatureIDs = oFeatures.data.map(oFeature => Number(oFeature?.FeatureID));
                            if (aFeatureIDs.some(iFeatureID => !Number.isSafeInteger(iFeatureID) || iFeatureID <= 0)) {
                                throw new Error("Invalid package feature identifier");
                            }

                            const oResponse = await this.ajaxUpdateWithJQuery("Package", {
                                data: { IsActive: 0, PreferredPackage: null, PackagePriority: null, Features: "" },
                                filters: { PackageID: sPackageID }
                            });
                            if (oResponse?.success === false || oResponse?.error) {
                                throw new Error("Package inactivation rejected");
                            }

                            let bResetFailed = false;
                            try {
                                const oResetResponse = await this.ajaxUpdateWithJQuery("PackageComparison", {
                                    Package: sPreferredPackage,
                                    data: aFeatureIDs.map(iFeatureID => ({ FeatureID: iFeatureID, Value: 0 }))
                                });
                                bResetFailed = oResetResponse?.success === false || Boolean(oResetResponse?.error);
                            } catch {
                                bResetFailed = true;
                            }
                            MessageToast.show(bResetFailed
                                ? this._text("packageInactivateTierResetFailed", [sPreferredPackage])
                                : this._text("packageInactivated"));
                            await this._loadPackages();
                        });
                    } catch {
                        MessageToast.show(this._text("packageInactivateFailed"));
                    }
                }
            });
        },

        onDownloadPackages: async function () {
            if (this._bPackageBusy) {
                return;
            }
            const aPackages = this.byId("packagesTable").getItems()
                .filter(oItem => oItem.isA("sap.m.ColumnListItem"))
                .map(oItem => oItem.getBindingContext("packages").getObject());
            if (!aPackages.length) {
                MessageToast.show(this._text("noPackagesFound"));
                return;
            }

            const aColumns = [
                ["PackageName", "packageName"],
                ["Price", "facilityPriceLabel", true],
                ["DurationDays", "packageDurationDays", true],
                ["PreferredPackage", "packagePreferred"],
                ["Description", "description"],
                ["IsFreeTrialAvailable", "packageFreeTrial"],
                ["FreeTrialDays", "packageFreeTrialDays", true],
                ["DiscountType", "packageDiscountType"],
                ["DiscountValue", "packageDiscountValue", true],
                ["DiscountValidFrom", "packageDiscountValidFrom"],
                ["DiscountValidTo", "packageDiscountValidTo"],
                ["PackagePriority", "packagePriority", true]
            ];
            const fnNumberCell = vValue => {
                const nValue = Number(vValue);
                return vValue != null && vValue !== "" && Number.isFinite(nValue) ? nValue : vValue;
            };
            const aPackageRows = [
                aColumns.map(([, sKey]) => this._text(sKey)),
                ...aPackages.map(oPackage => {
                    const oRow = {
                        ...oPackage,
                        DiscountValidFrom: this.Formatter.formatDateString(oPackage.DiscountValidFrom),
                        DiscountValidTo: this.Formatter.formatDateString(oPackage.DiscountValidTo),
                        IsFreeTrialAvailable: this._text(oPackage.IsFreeTrialAvailable ? "yes" : "no"),
                        DiscountType: this.formatDiscountType(oPackage.DiscountType)
                    };
                    return aColumns.map(([sProperty, , bNumeric]) => bNumeric ? fnNumberCell(oRow[sProperty]) : oRow[sProperty]);
                })
            ];

            try {
                await this._withPackageBusyDialog(async () => {
                    const oXlsx = window.XLSX;
                    if (!oXlsx?.utils?.aoa_to_sheet || !oXlsx.writeFile) {
                        throw new Error("Spreadsheet writer unavailable");
                    }
                    const oFeatures = await this.ajaxReadWithJQuery("Package_Feature_Comparison", {}, false);
                    if (oFeatures?.success === false || oFeatures?.error || !Array.isArray(oFeatures?.data)) {
                        throw new Error("Invalid feature comparison response");
                    }
                    const aTierColumns = PACKAGE_TIERS.map(oTier => oTier.key);
                    const aFeatureRows = [
                        ["FeatureID", "Application", ...aTierColumns],
                        ...oFeatures.data.map(oFeature => [
                            fnNumberCell(oFeature.FeatureID),
                            oFeature.Application,
                            ...aTierColumns.map(sTier => fnNumberCell(oFeature[sTier]))
                        ])
                    ];
                    const fnMakeSheet = aRows => {
                        const oSheet = oXlsx.utils.aoa_to_sheet(aRows);
                        oSheet["!cols"] = aRows[0].map((_, iColumn) => ({
                            wch: Math.min(48, aRows.reduce((iWidth, aRow) =>
                                Math.max(iWidth, String(aRow[iColumn] ?? "").length + 2), 12))
                        }));
                        return oSheet;
                    };
                    const oFeatureSheet = fnMakeSheet(aFeatureRows);
                    // Color51 is dark green (#003300) in the default Excel palette.
                    const sFeatureFlagFormat = '[Color51][=1]"\u2713";[Red][=0]"\u2717";General';
                    for (let iRow = 1; iRow < aFeatureRows.length; iRow++) {
                        for (let iColumn = 2; iColumn < aFeatureRows[iRow].length; iColumn++) {
                            const vFlag = aFeatureRows[iRow][iColumn];
                            if (vFlag === 0 || vFlag === 1) {
                                const sAddress = oXlsx.utils.encode_cell({ r: iRow, c: iColumn });
                                oFeatureSheet[sAddress].z = sFeatureFlagFormat;
                            }
                        }
                    }
                    oXlsx.writeFile({
                        SheetNames: ["Packages", "Package_Features"],
                        Sheets: {
                            Packages: fnMakeSheet(aPackageRows),
                            Package_Features: oFeatureSheet
                        }
                    }, "Packages.xlsx");
                });
                MessageToast.show(this._text("packageDownloaded"));
            } catch {
                MessageToast.show(this._text("packageDownloadFailed"));
            }
        },

        formatDiscountType: function (sType) {
            const sKey = DISCOUNT_TYPES[sType || "None"];
            return typeof sKey === "string" ? this._text(sKey) : sType;
        },

        formatPackageDiscountValue: function (sType, vValue, sCurrency) {
            return this.Formatter.formatDiscount(sType === "Flat" ? "Fixed Amount" : sType, vValue, sCurrency);
        },

        _getSelectedPackages: function () {
            return this.byId("packagesTable").getSelectedItems().map(oItem => oItem.getBindingContext("packages").getObject());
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
