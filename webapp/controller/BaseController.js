sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "../model/formatter",
  "sap/m/MessageToast",
  "sap/ui/unified/CalendarLegend",
  "sap/ui/unified/CalendarLegendItem",
  "sap/ui/unified/DateTypeRange"
], function (Controller, JSONModel, Formatter, MessageToast) {
  "use strict";

  const MEMBER_IDENTITY_DOCUMENT_TYPES = ["Aadhaar Card", "Pan Card", "Driving License", "Passport"];

  return Controller.extend("sap.ui.com.project1.controller.BaseController", {
    Formatter: Formatter,
    // Router Code 

    //Common read call for all the app
    async ajaxReadWithJQuery(sUrl, filter, bCache) {
      const queryString = new URLSearchParams(filter).toString();
      return new Promise((resolve, reject) => {
        $.ajax({
          url: this.getOwnerComponent().getModel("LoginModel").getData().url + sUrl + "?" + queryString,
          method: "GET",
          cache: bCache,
          headers: this.getOwnerComponent().getModel("LoginModel").getData().headers,
          success: (data) => {
            resolve(data);
          },
          error: (error) => {
            reject(error);
          }
        });
      });
    },

    _getAllowedMemberDocumentType(vDocumentType) {
      const sType = String(vDocumentType || "").trim().replace(/\s+/g, " ").toLowerCase();
      return MEMBER_IDENTITY_DOCUMENT_TYPES.find(sKey => sKey.toLowerCase() === sType) || "";
    },

    async _readMemberIdentityDocuments(sMemberID, bFilterByType = false) {
      const sKey = String(sMemberID ?? "").trim();
      if (!sKey) return [];
      const oFilters = { MemberID: sKey };
      if (bFilterByType) oFilters.DocumentType = MEMBER_IDENTITY_DOCUMENT_TYPES.join(",");
      const oResponse = await this.ajaxReadWithJQuery("HM_Documentonly", oFilters, false);
      const aLists = [oResponse?.HM_Documentonly, oResponse?.Documents, oResponse?.data];
      const oSingle = [oResponse, ...aLists].find(v => v && typeof v === "object" && ("DocumentType" in v || "DocumentID" in v));
      const aRows = Array.isArray(oResponse) ? oResponse :
        (aLists.find(Array.isArray) || (oSingle ? [oSingle] : (aLists.includes(null) ? [] : null)));
      if (!aRows || oResponse?.success === false || oResponse?.error) {
        throw new Error(this.getI18nText("BK_unableLoadMember"));
      }

      // A member-scoped response may omit MemberID. Do not infer it if the response mixes members.
      const bMixedMembers = aRows.some(oRow => oRow?.MemberID && String(oRow.MemberID).trim() !== sKey);
      const aDocuments = [];
      for (const oRow of aRows) {
        const sType = this._getAllowedMemberDocumentType(oRow?.DocumentType);
        if (!sType || (oRow.MemberID && String(oRow.MemberID).trim() !== sKey)) continue;
        const vFile = [oRow.File, oRow.Attachment, oRow.Document].find(v => typeof v === "string"
          ? v.trim().replace(/^data:[^,]*;base64,/i, "").trim()
          : v?.type === "Buffer" && Array.isArray(v.data) && v.data.length);
        aDocuments.push({ ...oRow, MemberID: oRow.MemberID || (bMixedMembers ? "" : sKey), DocumentType: sType, File: vFile || "" });
      }
      return aDocuments;
    },

    async _fetchMemberDocument(sMemberID) {
      const hasFile = oRow => oRow.MemberID && oRow.File;
      let oDocument;
      try {
        oDocument = (await this._readMemberIdentityDocuments(sMemberID, true)).find(hasFile);
      } catch (oError) {
        if (oError?.status === 401 || oError?.status === 403) {
          throw oError;
        }
      }
      if (!oDocument) {
        oDocument = (await this._readMemberIdentityDocuments(sMemberID)).find(hasFile);
      }
      const sFile = this._fileToBase64(oDocument?.File).trim().replace(/^data:[^,]*;base64,/i, "");
      const sName = String(oDocument?.FileName || oDocument?.DocumentName || "").trim() || oDocument?.DocumentType || "";
      return {
        DocumentID: oDocument?.DocumentID || "", DocumentType: oDocument?.DocumentType || "",
        FileName: sName, DocumentName: sName, FileType: oDocument?.FileType || "",
        File: sFile, Document: sFile, Attachment: sFile,
        Documents: oDocument ? [{ ...oDocument, File: sFile }] : []
      };
    },

    _fileToBase64(vFile) {
      if (typeof vFile === "string") return vFile;
      if (vFile?.type !== "Buffer" || !Array.isArray(vFile.data)) return "";
      let sBinary = "";
      for (let i = 0; i < vFile.data.length; i += 8192) {
        sBinary += String.fromCharCode(...vFile.data.slice(i, i + 8192));
      }
      return btoa(sBinary);
    },

    async _saveMemberWithIdentityDocument(oMember, oDraft, bCreate, sPreviousType) {
      const sType = this._getAllowedMemberDocumentType(oDraft.DocumentType);
      const sFile = this._fileToBase64(oDraft.File || oDraft.Document).trim();
      const bUpload = !!oDraft.DocumentFile || (bCreate && !!sFile);
      const aRemoved = oDraft.PendingDeletedDocumentIDs || [];
      if (oDraft.ProcessingActive) throw new Error(this.getI18nText("Pleasewaitimagesarestillbeingprocessed"));
      if (!oMember.MemberID || !oMember.UserID || (bUpload && (!sType || !sFile))) {
        throw new Error(this.getI18nText("failedSaveMember"));
      }
      if (!bUpload && sPreviousType && sType && sPreviousType !== sType) {
        throw new Error(this.getI18nText("pleaseUploadFileForDocumentType", [sType]));
      }

      let bDeleted = false;
      if (!bCreate && (bUpload || aRemoved.length)) {
        // Read all four types for this member, not just the single file shown in the dialog.
        const aExisting = await this._readMemberIdentityDocuments(oMember.MemberID);
        const aDelete = aExisting.filter(oRow => bUpload || aRemoved.includes(String(oRow.DocumentID ?? "").trim()));
        if (aDelete.some(oRow => !String(oRow.DocumentID ?? "").trim() ||
          String(oRow.MemberID ?? "").trim() !== String(oMember.MemberID).trim() ||
          (oRow.UserID && String(oRow.UserID).trim() !== String(oMember.UserID).trim()))) {
          throw new Error(this.getI18nText("failedDeleteDocumentfromServer"));
        }
        for (const sID of new Set(aDelete.map(oRow => String(oRow.DocumentID).trim()))) {
          const oResult = await this.ajaxDeleteWithJQuery("HM_CustomerDocument", { filters: { DocumentID: sID } });
          if (oResult?.success === false || oResult?.error) throw new Error(this.getI18nText("failedDeleteDocumentfromServer"));
          bDeleted = true;
        }
      }

      // No old DocumentID and no old files: this is a new attachment, not an update of the deleted row.
      const oEntry = { ...oMember };
      if (bUpload) {
        oEntry.Documents = [{ MemberID: oMember.MemberID, UserID: oMember.UserID, DocumentType: sType,
          FileName: oDraft.DocumentName, FileType: oDraft.FileType, File: sFile }];
      } else if (bCreate) {
        oEntry.Documents = [];
      }
      const oPayload = { data: [{ Members: [oEntry] }] };
      try {
        const oResult = bCreate ? await this.ajaxCreateWithJQuery("HM_MemberDocument", oPayload) :
          await this.ajaxUpdateWithJQuery("HM_MemberDocument", oPayload);
        if (oResult?.success === false || oResult?.error) throw new Error(this.getI18nText("failedSaveMember"));
        return oResult;
      } catch (oError) {
        if (bUpload && bDeleted) throw new Error(this.getI18nText("memberReplacementUploadFailed"));
        throw oError;
      }
    },

    async _readComplaintsWithBookingStatus(sUserID) {
      const oFilter = { UserID: sUserID };
      const [oComplaintResponse, oBookingResponse] = await Promise.all([
        this.ajaxReadWithJQuery("HM_Complaint", oFilter),
        this.ajaxReadWithJQuery("CustomerAndPayment", oFilter).catch(() => null)
      ]);
      const aBookings = Array.isArray(oBookingResponse?.BookingData) ? oBookingResponse.BookingData : [];
      const mBookingStatuses = new Map(aBookings.map(oBooking => [
        String(oBooking?.BookingID ?? "").trim(),
        String(oBooking?.Status || oBooking?.BookingStatus || "").trim()
      ]));

      const vData = oComplaintResponse?.data;
      const aComplaints = Array.isArray(vData) ? vData : (vData ? [vData] :
        (Array.isArray(oComplaintResponse?.ComplaintData) ? oComplaintResponse.ComplaintData :
          (Array.isArray(oComplaintResponse?.commentData) ? oComplaintResponse.commentData : [])));

      return aComplaints.map(oComplaint => {
        const sBookingID = String(oComplaint.BookingID ?? "").trim();
        return {
          ...oComplaint,
          BookingStatus: sBookingID ? mBookingStatuses.get(sBookingID) || "" : ""
        };
      });
    },

    async _validateComplaintBookingForUpdate(oModel, vComplaintID) {
      // The form's BookingID can change. Check the booking on the saved complaint.
      const oComplaint = (oModel.getProperty("/complain") || []).find(oRow => oRow.ComplaintID === vComplaintID);
      const sBookingID = String(oComplaint?.BookingID ?? "").trim();
      let sBookingStatus = "";

      if (sBookingID) {
        const oResponse = await this.ajaxReadWithJQuery("HM_Booking", { BookingID: sBookingID }).catch(() => null);
        const oBooking = Array.isArray(oResponse?.commentData) ? oResponse.commentData.find(
          oRow => String(oRow?.BookingID ?? "").trim() === sBookingID
        ) : null;
        sBookingStatus = String(oBooking?.Status || oBooking?.BookingStatus || "").trim();

        (oModel.getProperty("/complain") || []).forEach((oRow, iIndex) => {
          if (String(oRow.BookingID ?? "").trim() === sBookingID && oRow.BookingStatus !== sBookingStatus) {
            oModel.setProperty(`/complain/${iIndex}/BookingStatus`, sBookingStatus);
          }
        });
      }

      if (Formatter.canEditComplaintForBooking(sBookingStatus)) {
        return true;
      }

      MessageToast.show(this.getI18nText(sBookingStatus ? "complaintEditCompletedBooking" : "complaintEditUnknownBookingStatus"));
      return false;
    },

    // 1. Router access - completely safe
    getRouter: function () {
      return sap.ui.core.UIComponent.getRouterFor(this);
    },

    // 3. Navigation helper (optional, but consistent with other controllers)
    navTo: function (routeName, parameters, bReplace) {
      this.getRouter().navTo(routeName, parameters, bReplace);
    },

    // Exit the booking flow. If a caller (e.g. the Admin "Book for Yourself"
    // dialog) seeded HostelModel>/ReturnRoute, navigate there and clear it;
    // otherwise fall back to the public hostel page.
    navBackFromBooking: function () {
      var oHostelModel = sap.ui.getCore().getModel("HostelModel");
      var sReturnRoute = oHostelModel ? oHostelModel.getProperty("/ReturnRoute") : "";
      if (oHostelModel && sReturnRoute) {
        oHostelModel.setProperty("/ReturnRoute", "");
      }
      this.getOwnerComponent().getRouter().navTo(sReturnRoute || "RouteHostel");
    },

    // 4. Check if model exists helper (optional)
    getModel: function (sName) {
      return this.getView().getModel(sName);
    },

    // 5. Set model helper (optional)
    setModel: function (oModel, sName) {
      return this.getView().setModel(oModel, sName);
    },

    //Common create call for all the app
    async ajaxCreateWithJQuery(sUrl, oPayLoad) {
      return new Promise((resolve, reject) => {
        $.ajax({
          url: this.getView().getModel("LoginModel").getData().url + sUrl,
          method: "POST",
          data: JSON.stringify(oPayLoad),
          headers: this.getView().getModel("LoginModel").getData().headers,
          success: function (data) {
            resolve(data);
          },
          error: function (error) {
            reject(error);
          }
        });
      });
    },

    //Common update call for all the app
    async ajaxUpdateWithJQuery(sUrl, oPayLoad) {
      return new Promise((resolve, reject) => {
        $.ajax({
          url: this.getView().getModel("LoginModel").getData().url + sUrl,
          method: "PUT",
          data: JSON.stringify(oPayLoad),
          headers: this.getView().getModel("LoginModel").getData().headers,
          success: function (data) {
            resolve(data);
          },
          error: function (error) {
            reject(error);
          }
        });
      });
    },

    //Common delete call for all the app
    async ajaxDeleteWithJQuery(sUrl, oPayLoad) {
      return new Promise((resolve, reject) => {
        $.ajax({
          url: this.getView().getModel("LoginModel").getData().url + sUrl,
          method: "DELETE",
          contentType: "application/json",
          dataType: "json",
          data: JSON.stringify(oPayLoad),
          headers: this.getView().getModel("LoginModel").getData().headers,
          success: function (data) {
            resolve(data);
          },
          error: function (error) {
            reject(error);
          }
        });
      });
    },

    //fragment date picker function
    _FragmentDatePickersReadOnly: function (aIds) {
      aIds.forEach(function (sId) {
        var oDatePicker = sap.ui.getCore().byId(sId);
        if (oDatePicker) {
          oDatePicker.addEventDelegate({
            onAfterRendering: function () {
              var oInputDom = oDatePicker.getDomRef("inner");
              if (oInputDom) {
                oInputDom.setAttribute("readonly", true); // Prevent typing
                oInputDom.style.cursor = "pointer";
              }
            }
          }, oDatePicker);
          // Open calendar on click
          oDatePicker.attachBrowserEvent("click", function () {
            var oIconDomRef = oDatePicker.getDomRef("icon");
            if (oIconDomRef) {
              oIconDomRef.click(); // simulate icon click to open calendar
            }
          });
        }
      });
    },

    _ViewDatePickersReadOnly: function (aIds, oView) {
      aIds.forEach(function (sId) {
        var oDatePicker = oView.byId(sId);
        if (oDatePicker) {
          oDatePicker.addEventDelegate({
            onAfterRendering: function () {
              var oInputDom = oDatePicker.getDomRef("inner");
              if (oInputDom) {
                oInputDom.setAttribute("readonly", true); // Prevent typing
                oInputDom.style.cursor = "pointer";
              }
            }
          }, oDatePicker);
          // Open calendar on click
          oDatePicker.attachBrowserEvent("click", function () {
            var oIconDomRef = oDatePicker.getDomRef("icon");
            if (oIconDomRef) {
              oIconDomRef.click(); // simulate icon click to open calendar
            }
          });
        }
      });
    },

    showSyncBusyDialog: function () {
      if (!this._oSyncBusyOverlay) {
        var oOverlay = document.createElement("div");
        oOverlay.setAttribute("data-sync-busy", "1");
        oOverlay.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.01);";

        var oDialog = document.createElement("div");
        oDialog.style.cssText = "background:transparent;padding:2rem;text-align:center;";

        var oImg = document.createElement("img");
        oImg.src = "./image/image.png";
        oImg.style.cssText = "width:100px;height:100px;";

        var sKeyframes = "@keyframes syncBusySpin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }";
        if (!document.getElementById("_syncBusySpinStyle")) {
          var oStyle = document.createElement("style");
          oStyle.id = "_syncBusySpinStyle";
          oStyle.textContent = sKeyframes;
          document.head.appendChild(oStyle);
        }
        oImg.style.animation = "syncBusySpin 3s linear infinite";

        oDialog.appendChild(oImg);
        oOverlay.appendChild(oDialog);
        document.body.appendChild(oOverlay);

        this._oSyncBusyOverlay = oOverlay;
      }
      this._oSyncBusyOverlay.style.display = "flex";
    },

    closeSyncBusyDialog: function () {
      if (this._oSyncBusyOverlay) {
        this._oSyncBusyOverlay.style.display = "none";
      }
    },

    getBusyDialog: function () {
      if (!this._pBusyDialog) {
        this._pBusyDialog = sap.ui.core.Fragment.load({
          name: "sap.ui.com.project1.fragment.BusyIndicator",
          controller: this
        }).then(function (oBusyDialog) {
          this.getView().addDependent(oBusyDialog);
          return oBusyDialog;
        }.bind(this));
      }

      this._pBusyDialog.then(function (oBusyDialog) {
        this.oBusyDialog = oBusyDialog;
        this.oBusyDialog.open();

      }.bind(this));
    },

    closeBusyDialog: function () {
      if (this.oBusyDialog) {
        this.oBusyDialog.close();
      }
    },

    // Reusable read-only text dialog (fragment: DetailsViewDialog).
    // Usage: this.openDetailsViewDialog("Column Title", "content text")
    openDetailsViewDialog: function (sTitle, sText) {
      if (!this._pDetailsViewDialog) {
        this._pDetailsViewDialog = sap.ui.core.Fragment.load({
          name: "sap.ui.com.project1.fragment.DetailsViewDialog",
          controller: this
        }).then(function (oDialog) {
          this.getView().addDependent(oDialog);
          return oDialog;
        }.bind(this));
      }

      return this._pDetailsViewDialog.then(function (oDialog) {
        if (!this._oDetailsDialogModel) {
          this._oDetailsDialogModel = new JSONModel({ title: "", text: "" });
          oDialog.setModel(this._oDetailsDialogModel, "detailsDialog");
        }
        this._oDetailsDialogModel.setProperty("/title", sTitle || "");
        this._oDetailsDialogModel.setProperty("/text", sText || "");
        oDialog.open();
      }.bind(this));
    },

    closeDetailsViewDialog: function () {
      if (!this._pDetailsViewDialog) {
        return;
      }
      this._pDetailsViewDialog.then(function (oDialog) {
        if (oDialog.isOpen()) {
          oDialog.close();
        }
      });
    },

    onDetailsViewDialogClose: function () {
      this.closeDetailsViewDialog();
    },

    _fetchCommonData: async function (entityName, modelName, filter = "") {
      if (modelName.split(" ")[1] === "TraineeFlag") {
        var flag = modelName.split(" ")[1]
        modelName = modelName.split(" ")[0];
      }
      if (!this.getOwnerComponent().getModel("LoginModel")) {
        this.closeBusyDialog();
        return;
      }
      let url = this.getOwnerComponent().getModel("LoginModel").getData().url + entityName;
      try {
        await new Promise((resolve, reject) => {
          $.ajax({
            url: url,
            method: "GET",
            headers: this.getOwnerComponent().getModel("LoginModel").getData().headers,
            data: filter,
            success: function (data) {
              if (data) {
                var oModel = new JSONModel(data.data);
                this.getOwnerComponent().setModel(oModel, modelName);
              }
              resolve(data);
              if (flag === "TraineeFlag") {
                this.closeBusyDialog();
              }
            }.bind(this),
            error: function (err) {
              reject(err);
            }
          });
        });

      } catch (error) {
        sap.m.MessageToast.show(error.responseJSON?.message || "Technical Error, Please Contact the Administrator");
      }
    },

    onClearAndSearch: function (sFilterBarId) {
      var oFilterBar = this.byId(sFilterBarId);
      if (oFilterBar) {
        oFilterBar.clear(); // Clear all filters in the FilterBar
      }
    },

    _carouselTimers: new Map(),

    /* Start auto-slide + interaction handling using native SAP UI5 Carousel properties */
    _startAllCarouselsAutoSlide: function (iDelay = 3000) {
      try {
        const oView = this.getView();
        if (!oView) return;

        const aCarousels = oView.findAggregatedObjects(true, c => c?.isA("sap.m.Carousel"));

        aCarousels.forEach(carousel => {
          if (!carousel || carousel.bIsDestroyed) return;

          const pages = carousel.getPages();
          if (!pages || pages.length <= 1) return;

          /* Stop any old timers for this carousel (for backward compatibility) */
          this._clearCarouselTimer(carousel.getId());

          /* Use native SAP UI5 Carousel auto-play properties instead of manual setInterval */
          carousel.setAutoPlay(true);
          carousel.setAutoPlayDelay(iDelay);

          /* ------------ USER INTERACTION LOGIC ------------- */

          /* Pause immediately when user touches/clicks */
          const fnPause = () => {
            carousel.setAutoPlay(false);
            carousel._userTouched = true;
          };

          carousel.attachBrowserEvent("touchstart", fnPause);
          carousel.attachBrowserEvent("mousedown", fnPause);

          /* If the user swipes to the next image → resume after delay */
          if (carousel.onAfterSwipe) {
            const origSwipeFn = carousel.onAfterSwipe.bind(carousel);

            carousel.onAfterSwipe = (e) => {
              origSwipeFn?.(e);
              clearTimeout(carousel._resumeTimer);

              carousel._resumeTimer = setTimeout(() => {
                if (carousel && !carousel.bIsDestroyed && pages.length > 1) {
                  carousel.setAutoPlay(true);
                }
              }, 2000); // resume 2 sec after swipe
            };
          }

          /* If user just taps without swiping → resume later */
          const fnEnd = () => {
            clearTimeout(carousel._resumeTimer);
            carousel._resumeTimer = setTimeout(() => {
              if (carousel && !carousel.bIsDestroyed && pages.length > 1) {
                carousel.setAutoPlay(true);
              }
            }, 3000); // resume after 3 sec idle
          };

          carousel.attachBrowserEvent("touchend", fnEnd);
          carousel.attachBrowserEvent("mouseup", fnEnd);

          /* ------------ END INTERACTION LOGIC ------------- */
        });

      } catch (err) {
        console.error("Auto Slide Error:", err);
      }
    },

    _openAdvertisementPreview: async function (oEvent) {
      const oView = this.getView();
      const oSource = oEvent.getSource();
      const oContext = oSource.getBindingContext("AdvertisementModel");
      const aPathMatch = oContext?.getPath().match(/\/(\d+)$/);
      const iPageIndex = aPathMatch ? Number(aPathMatch[1]) : 0;
      const oAdvertisement = oContext?.getObject();

      try {
        await this._preloadAdvertisementImage(oAdvertisement?.image, oSource.getDomRef());
        const oDialog = await this._loadAdvertisementPreviewDialog();
        if (oView.bIsDestroyed) {
          oDialog.destroy();
          this._oAdvertisementPreviewDialog = null;
          return;
        }

        const oAdvertisementModel = oView.getModel("AdvertisementModel");
        const oCarousel = oView.byId("advertisementPreviewCarousel");
        if (!oAdvertisementModel || !oCarousel || oCarousel.bIsDestroyed) {
          throw new Error("Advertisement preview is not available");
        }

        // The dialog is a view dependent, but assigning the current model
        // explicitly also covers model replacement and hot-reload scenarios.
        oDialog.setModel(oAdvertisementModel, "AdvertisementModel");
        const fnActivatePage = function () {
          const oPage = oCarousel.getPages()[iPageIndex];
          if (oPage) {
            oCarousel.setActivePage(oPage.getId());
          }
          return !!oPage;
        };

        if (!fnActivatePage()) {
          oCarousel.getBinding("pages")?.attachEventOnce("change", fnActivatePage);
        }
        oDialog.open();
      } catch (oError) {
        this._stopAdvertisementPreviewAutoSlide();
        if (this._oAdvertisementPreviewDialog && !this._oAdvertisementPreviewDialog.bIsDestroyed) {
          this._oAdvertisementPreviewDialog.destroy();
        }
        this._oAdvertisementPreviewDialog = null;
        this._pAdvertisementPreviewDialog = null;
        if (!oView.bIsDestroyed) {
          console.error("Failed to load advertisement preview:", oError);
          MessageToast.show(this.getI18nText("errorOccurred"));
        }
      }
    },

    _loadAdvertisementPreviewDialog: function () {
      if (this._oAdvertisementPreviewDialog && !this._oAdvertisementPreviewDialog.bIsDestroyed) {
        return Promise.resolve(this._oAdvertisementPreviewDialog);
      }

      this._oAdvertisementPreviewDialog = null;
      if (!this._pAdvertisementPreviewDialog) {
        this._pAdvertisementPreviewDialog = this.loadFragment({
          name: "sap.ui.com.project1.fragment.AdvertisementPreview"
        }).then(function (oDialog) {
          this._oAdvertisementPreviewDialog = oDialog;
          this._pAdvertisementPreviewDialog = null;
          return oDialog;
        }.bind(this), function (oError) {
          this._pAdvertisementPreviewDialog = null;
          throw oError;
        }.bind(this));
      }

      return this._pAdvertisementPreviewDialog;
    },

    _preloadAdvertisementImage: function (sSource, oRenderedImage) {
      if (oRenderedImage?.complete && oRenderedImage.naturalWidth > 0) {
        return Promise.resolve();
      }

      return new Promise(function (resolve, reject) {
        if (!sSource) {
          reject(new Error("Advertisement image source is missing"));
          return;
        }

        const oImage = new window.Image();
        oImage.onload = resolve;
        oImage.onerror = function () {
          reject(new Error("Advertisement image could not be loaded"));
        };
        oImage.src = sSource;
      });
    },

    onAdvertisementPreviewAfterOpen: function (oEvent) {
      this._stopAdvertisementPreviewAutoSlide();
      const oDialog = oEvent.getSource();
      const oCarousel = this.byId("advertisementPreviewCarousel");
      if (!oCarousel || oCarousel.getPages().length <= 1) {
        return;
      }

      // UI5 1.136 has no native Carousel auto-play property.
      this._iAdvertisementPreviewTimer = setInterval(function () {
        if (oDialog.bIsDestroyed || oCarousel.bIsDestroyed || !oDialog.isOpen()) {
          this._stopAdvertisementPreviewAutoSlide();
          return;
        }
        if (oCarousel.getPages().length > 1) {
          oCarousel.next();
        }
      }.bind(this), 3000);
    },

    _stopAdvertisementPreviewAutoSlide: function () {
      clearInterval(this._iAdvertisementPreviewTimer);
      this._iAdvertisementPreviewTimer = null;
    },

    onCloseAdvertisementPreview: function () {
      this._stopAdvertisementPreviewAutoSlide();
      this._oAdvertisementPreviewDialog?.close();
    },

    onAdvertisementPreviewAfterClose: function (oEvent) {
      this._stopAdvertisementPreviewAutoSlide();
      const oDialog = oEvent.getSource();
      oDialog.destroy();
      if (this._oAdvertisementPreviewDialog === oDialog) {
        this._oAdvertisementPreviewDialog = null;
      }
      this._pAdvertisementPreviewDialog = null;
    },

    onAdvertisementPreviewImagePress: function (oEvent) {
      const sUrl = oEvent.getSource().getBindingContext("AdvertisementModel")?.getProperty("url");

      try {
        const oUrl = new URL(sUrl);
        if (!["http:", "https:"].includes(oUrl.protocol)) {
          throw new Error("Invalid advertisement URL protocol");
        }
        window.open(oUrl.href, "_blank", "noopener,noreferrer");
      } catch (oError) {
        MessageToast.show(this.getI18nText("errorOccurred"));
      }
    },

    /* Stop autoplay for one carousel - using native auto-play properties */
    _pauseCarouselAutoSlide: function (carousel) {
      carousel.setAutoPlay(false);
      // Also clear any manual timer for backward compatibility
      const id = carousel.getId();
      if (this._carouselTimers.has(id)) {
        clearInterval(this._carouselTimers.get(id));
        this._carouselTimers.delete(id);
      }
    },

    /* Resume autoplay safely - using native auto-play properties */
    _resumeCarouselAutoSlide: function (carousel, iDelay = 3000) {
      if (!carousel || carousel.bIsDestroyed) return;

      const pages = carousel.getPages();
      if (!pages || pages.length <= 1) return;

      // Use native auto-play
      carousel.setAutoPlayDelay(iDelay);
      carousel.setAutoPlay(true);
    },

    /* Kill all autoplay timers */
    _clearCarouselTimer: function (id) {
      if (this._carouselTimers.has(id)) {
        clearInterval(this._carouselTimers.get(id));
        this._carouselTimers.delete(id);
      }
    },

    _clearAllCarouselTimers: function () {
      this._carouselTimers.forEach(interval => clearInterval(interval));
      this._carouselTimers.clear();
    },

    /* Auto cleanup with View destruction */
    onExit: function () {
      this._stopAdvertisementPreviewAutoSlide();
      this._clearAllCarouselTimers();
      this._detachSignInDialogEscapeGuard();
    },

    // ─── Sign-in dialog: block Escape / hardware-back dismissal on all devices ───
    onSignInDialogEscape: function (oPromise) {
      if (oPromise && typeof oPromise.reject === "function") {
        oPromise.reject();
      }
    },

    onSignInDialogAfterOpen: function (oEvent) {
      var oDialog = oEvent && oEvent.getSource();
      if (!oDialog) {
        return;
      }
      this._attachSignInDialogEscapeGuard(oDialog);
    },

    _attachSignInDialogEscapeGuard: function (oDialog) {
      this._detachSignInDialogEscapeGuard();
      if (!oDialog) {
        return;
      }

      this._oGuardedSignInDialog = oDialog;

      this._fnSignInDialogKeyGuard = function (oEvent) {
        if (!this._oGuardedSignInDialog || !this._oGuardedSignInDialog.isOpen()) {
          return;
        }

        var sKey = oEvent.key;
        var iKeyCode = oEvent.keyCode || oEvent.which;
        var bIsEscape = sKey === "Escape" || sKey === "Esc" ||
          sKey === "UIKeyInputEscape" || iKeyCode === 27;

        if (!bIsEscape) {
          return;
        }

        oEvent.preventDefault();
        oEvent.stopPropagation();
        if (typeof oEvent.stopImmediatePropagation === "function") {
          oEvent.stopImmediatePropagation();
        }
      }.bind(this);

      // Capture phase intercepts before UI5 Popup key handling on Windows/macOS/mobile WebViews
      document.addEventListener("keydown", this._fnSignInDialogKeyGuard, true);

      this._fnSignInDialogBackGuard = function (oEvent) {
        if (this._oGuardedSignInDialog && this._oGuardedSignInDialog.isOpen()) {
          if (oEvent && typeof oEvent.preventDefault === "function") {
            oEvent.preventDefault();
          }
          if (oEvent && typeof oEvent.stopPropagation === "function") {
            oEvent.stopPropagation();
          }
        }
      }.bind(this);

      // Cordova / Capacitor Android hardware back button
      document.addEventListener("backbutton", this._fnSignInDialogBackGuard, false);

      if (!oDialog._svSignInEscapeGuardBound) {
        oDialog._svSignInEscapeGuardBound = true;
        oDialog.attachAfterClose(this._detachSignInDialogEscapeGuard, this);
      }
    },

    _detachSignInDialogEscapeGuard: function () {
      if (this._fnSignInDialogKeyGuard) {
        document.removeEventListener("keydown", this._fnSignInDialogKeyGuard, true);
        this._fnSignInDialogKeyGuard = null;
      }

      if (this._fnSignInDialogBackGuard) {
        document.removeEventListener("backbutton", this._fnSignInDialogBackGuard, false);
        this._fnSignInDialogBackGuard = null;
      }

      this._oGuardedSignInDialog = null;
    },

    scrollToSection: function (pageId, sectionId) {
      var page = this.byId(pageId);
      if (page && sectionId) {
        page.scrollToSection(this.byId(sectionId).getId());
      }
    },

    //Date picker common function 
    _makeDatePickersReadOnly: function (aIds) {
      var oView = this.getView();
      aIds.forEach(function (sId) {
        var oControl = oView.byId(sId);
        if (oControl) {
          var bIsValueHelp = oControl.getMetadata().getName() === "sap.m.Input" && oControl.getShowValueHelp && oControl.getShowValueHelp();

          oControl.addEventDelegate({
            onAfterRendering: function () {
              var oDomRef = oControl.getDomRef("inner");
              if (oDomRef) {
                oDomRef.setAttribute("readonly", true); // block typing
                oDomRef.style.cursor = "pointer";
              }
            }
          }, oControl);

          oControl.attachBrowserEvent("click", function () {
            var oIcon = oControl.getDomRef("icon");
            if (oIcon) {
              oIcon.click(); // open calendar or value help
            }
          });

          // Optional: prevent typing via keypress too (extra safe)
          oControl.attachBrowserEvent("keydown", function (oEvent) {
            oEvent.preventDefault();
          });
        }
      });
    },

    convertNumberToWords: function (value, currency) {
      return new Promise((resolve, reject) => {
        if (typeof value !== 'number') {
          value = parseFloat(value);
          if (isNaN(value)) {
            return reject(new TypeError('The value must be a valid number.'));
          }
        }
        if (typeof currency !== 'string' || currency.trim() === '') {
          return reject(new TypeError('The currency code must be a non-empty string.'));
        }

        const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
        const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
        const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

        const convertLessThanOneThousand = (num) => {
          let result = '';
          if (num >= 100) {
            result += units[Math.floor(num / 100)] + ' Hundred';
            num %= 100;
            if (num > 0) result += ' ';
          }
          if (num >= 20) {
            result += tens[Math.floor(num / 10)];
            num %= 10;
            if (num > 0) result += ' ';
          }
          if (num >= 10) {
            return result + teens[num - 10];
          }
          if (num > 0) {
            result += units[num];
          }
          return result.trim();
        };

        const toWordsIndian = (num) => {
          if (num === 0) return 'Zero';
          let words = '';
          const croreOfCrores = Math.floor(num / 100000000000000);
          if (croreOfCrores > 0) {
            words += toWordsIndian(croreOfCrores) + ' Crore ';
            num %= 100000000000000;
          }
          const lakhCrores = Math.floor(num / 1000000000000);
          if (lakhCrores > 0) {
            words += convertLessThanOneThousand(lakhCrores) + ' Lakh ';
            num %= 1000000000000;
          }
          const thousandCrores = Math.floor(num / 10000000000);
          if (thousandCrores > 0) {
            words += convertLessThanOneThousand(thousandCrores) + ' Thousand ';
            num %= 10000000000;
          }
          const crores = Math.floor(num / 10000000);
          if (crores > 0) {
            words += convertLessThanOneThousand(crores) + ' Crore ';
            num %= 10000000;
          }
          const lakhs = Math.floor(num / 100000);
          if (lakhs > 0) {
            words += convertLessThanOneThousand(lakhs) + ' Lakh ';
            num %= 100000;
          }
          const thousands = Math.floor(num / 1000);
          if (thousands > 0) {
            words += convertLessThanOneThousand(thousands) + ' Thousand ';
            num %= 1000;
          }
          if (num > 0) {
            words += convertLessThanOneThousand(num);
          }
          return words.trim();
        };

        const toWordsWestern = (num) => {
          if (num === 0) return 'Zero';
          let words = '';
          const quadrillions = Math.floor(num / 1000000000000000);
          if (quadrillions > 0) {
            words += toWordsWestern(quadrillions) + ' Quadrillion ';
            num %= 1000000000000;
          }
          const trillions = Math.floor(num / 1000000000000);
          if (trillions > 0) {
            words += toWordsWestern(trillions) + ' Trillion ';
            num %= 1000000000000;
          }
          const billions = Math.floor(num / 1000000000);
          if (billions > 0) {
            words += toWordsWestern(billions) + ' Billion ';
            num %= 1000000000;
          }
          const millions = Math.floor(num / 1000000);
          if (millions > 0) {
            words += convertLessThanOneThousand(millions) + ' Million ';
            num %= 1000000;
          }
          const thousands = Math.floor(num / 1000);
          if (thousands > 0) {
            words += convertLessThanOneThousand(thousands) + ' Thousand ';
            num %= 1000;
          }
          if (num > 0) {
            words += convertLessThanOneThousand(num);
          }
          return words.trim();
        };


        let currencyConfig = {
          majorSingular: 'Dollar',
          majorPlural: 'Dollars',
          minorSingular: 'Cent',
          minorPlural: 'Cents',
          system: 'Western'
        };

        const upperCurrency = currency.toUpperCase();

        if (upperCurrency === 'INR') {
          currencyConfig = {
            majorSingular: 'Rupee',
            majorPlural: 'Rupees',
            minorSingular: 'Paisa',
            minorPlural: 'Paise',
            system: 'Indian'
          };
        } else if (upperCurrency === 'AED') {
          currencyConfig = {
            majorSingular: 'Dirham',
            majorPlural: 'Dirhams',
            minorSingular: 'Fils',
            minorPlural: 'Fils',
            system: 'Western'
          };
        }

        const integerPart = Math.floor(value);
        const decimalPart = Math.round((value - integerPart) * 100);

        if (integerPart === 0 && decimalPart === 0) {
          return resolve(`Zero ${currencyConfig.majorPlural}`);
        }

        let integerWords = '';
        if (integerPart > 0) {
          if (currencyConfig.system === 'Indian') {
            integerWords = toWordsIndian(integerPart);
          } else {
            integerWords = toWordsWestern(integerPart);
          }
        }


        const majorUnit = integerPart === 1 ? currencyConfig.majorSingular : currencyConfig.majorPlural;
        let finalResult = integerPart > 0 ? `${integerWords} ${majorUnit}` : '';

        if (decimalPart > 0) {
          const decimalWords = convertLessThanOneThousand(decimalPart);
          const minorUnit = decimalPart === 1 ? currencyConfig.minorSingular : currencyConfig.minorPlural;
          if (finalResult) {
            finalResult += ` and ${decimalWords} ${minorUnit}`;
          } else {
            finalResult = `${decimalWords} ${minorUnit}`;
          }
        }

        resolve(`${finalResult.trim()} Only`);
      });
    },

    getI18nText: function (sKey, aParams) {
      const oResourceBundle = this.getOwnerComponent().getModel("i18n").getResourceBundle();
      return oResourceBundle.getText(sKey, aParams);
    },

    handleFileUpload: function (
      oEvent,
      oContext,
      sModelName,
      sAttachmentPath,
      sNamePath,
      sUploadFlagPath,
      sSuccessTextKey,
      sDuplicateTextKey,
      sNoFileKey,
      sErrorKey,
      fnValidateCallback
    ) {
      var that = this;
      const oFileUploader = oEvent.getSource();
      const oFiles = oFileUploader.oFileUpload.files;
      const oModel = oContext.getView().getModel(sModelName);
      const MAX_TOTAL_SIZE = 20 * 1024 * 1024; // 20 MB

      // No file selected
      if (!oFiles.length) {
        sap.m.MessageToast.show(oContext.getI18nText(sNoFileKey));
        return;
      }

      let attachments = oModel.getProperty(sAttachmentPath) || [];
      let uploadedFileNames = oModel.getProperty(sNamePath)
        ? oModel.getProperty("/attachments").map((item) => item.filename)
        : [];
      let currentTotalSize = attachments.reduce((sum, file) => sum + file.size, 0);

      // Calculate total size including new files
      let newFilesTotalSize = Array.from(oFiles).reduce((sum, file) => sum + file.size, 0);
      let finalTotalSize = currentTotalSize + newFilesTotalSize;

      // Check total size constraint
      if (finalTotalSize > MAX_TOTAL_SIZE) {
        sap.m.MessageToast.show("Total File Size Should not Exceed 20 MB.");
        return;
      }

      Array.from(oFiles).forEach((oFile) => {
        if (uploadedFileNames.includes(oFile.name)) {
          sap.m.MessageToast.show(oContext.getI18nText(sDuplicateTextKey, [oFile.name]));
          return;
        }

        const oReader = new FileReader();
        oReader.onload = (e) => {
          const sFileBinary = e.target.result.split(",")[1];

          attachments.push({
            filename: oFile.name,
            contentType: oFile.type,
            fileType: oFile.name.split(".")[(oFile.name.split(".").length - 1)],
            content: sFileBinary,
            encoding: "base64",
            size: oFile.size // Store file size for future calculations
          });

          oModel.setProperty(sAttachmentPath, attachments);
          oModel.setProperty(sUploadFlagPath, true);

          uploadedFileNames.push(oFile.name);
          oModel.setProperty(sNamePath, uploadedFileNames.join(", "));

          sap.m.MessageToast.show(oContext.getI18nText(sSuccessTextKey, [oFile.name]));

          // Re-validate button
          if (typeof fnValidateCallback === "function") {
            fnValidateCallback.call(oContext);
          }
        };

        oReader.onerror = () => {
          sap.m.MessageToast.show(oContext.getI18nText(sErrorKey, [oFile.name]));
        };

        oReader.readAsDataURL(oFile);
      });

      // Clear uploader for next selection
      oFileUploader.setValue("");
    },

    onAttachmentsTableDelete: function (oEvent) {
      const oTableItem = oEvent.getParameter("listItem"); // the item being deleted
      const oTable = oEvent.getSource(); // the table

      // Get model
      const oModel = this.getView().getModel("UploaderData");
      const aItems = oModel.getProperty("/attachments");

      // Find the index of the deleted item
      const iIndex = oTable.indexOfItem(oTableItem);

      if (iIndex > -1) {
        aItems.splice(iIndex, 1); // remove 1 item at that index
        oModel.setProperty("/attachments", aItems); // update the model
      }
    },

    showConfirmationDialog: function (sTitle, sMessage, fnOnConfirm, fnOnCancel, sOkText, sCancelText) {
      var oResourceBundle = this.getOwnerComponent().getModel("i18n").getResourceBundle();

      var dialog = new sap.m.Dialog({
        title: sTitle,
        type: "Message",
        icon: "sap-icon://question-mark",
        content: new sap.m.Text({ text: sMessage }),
        beginButton: new sap.m.Button({
          text: sOkText || oResourceBundle.getText("OkButton"),
          press: function () {
            dialog.close();

            // this.getBusyDialog(); // open BusyDialog immediately
            Promise.resolve()
              .then(function () {
                if (typeof fnOnConfirm === "function") {
                  return fnOnConfirm();
                }
              }.bind(this))
              .finally(function () {
                // this.closeBusyDialog(); // Always close BusyDialog
              }.bind(this));
          }.bind(this)
        }).addStyleClass("myUnifiedBtn"),
        endButton: new sap.m.Button({
          text: sCancelText || oResourceBundle.getText("CancelButton"),
          press: function () {
            dialog.close();

            // this.getBusyDialog(); // open BusyDialog immediately
            Promise.resolve()
              .then(function () {
                if (typeof fnOnCancel === "function") {
                  return fnOnCancel();
                }
              }.bind(this))
              .finally(function () {
                // this.closeBusyDialog(); // Always close BusyDialog
              }.bind(this));
          }.bind(this)
        }).addStyleClass("myUnifiedBtn"),
        afterClose: function () {
          dialog.destroy();
        }
      });

      dialog.open();
    },

   CommonLogoutFunction: function () {
      var oLoginModel = this.getOwnerComponent().getModel("LoginModel");
        const oUIModel = this.getOwnerComponent().getModel("UIModel");
        oUIModel.setProperty("/isLoggedIn", false);
        if (oLoginModel) {
        oLoginModel.setProperty("/EmployeeID", "");
        oLoginModel.setProperty("/UserID", "");
        oLoginModel.setProperty("/UserName", "");
        oLoginModel.setProperty("/EmployeeName", "");
        oLoginModel.setProperty("/Role", "");
        oLoginModel.setProperty("/Type", "");
        oLoginModel.setProperty("/BranchCode", "");
        oLoginModel.setProperty("/Salutation", "");
        oLoginModel.setProperty("/EmailID", "");
        oLoginModel.setProperty("/STDCode", "");
        oLoginModel.setProperty("/MobileNo", "");
        oLoginModel.setProperty("/Gender", "");
        oLoginModel.setProperty("/Country", "");
        oLoginModel.setProperty("/State", "");
        oLoginModel.setProperty("/City", "");
        oLoginModel.setProperty("/Address", "");
        oLoginModel.setProperty("/DateofBirth", "");
        oLoginModel.setProperty("/FileContent", "");
        oLoginModel.setProperty("/Photo", "");

        const oEmptyHostelModel = new JSONModel({});
        this.getOwnerComponent().setModel(oEmptyHostelModel, "HostelModel");
        sap.ui.getCore().setModel(oEmptyHostelModel, "HostelModel");
        this.getOwnerComponent().setModel(new JSONModel({}), "UserModel");
        sap.ui.getCore().setModel(null, "profileData");
        sap.ui.getCore().setModel(null, "LoginModel");

        localStorage.removeItem("isLoggedIn");
        localStorage.removeItem("_x9A1p");
        localStorage.removeItem("_k7LmQ");
        localStorage.removeItem("_aB39X");
        localStorage.removeItem("_mN72P");
        // localStorage.removeItem("activeTabs");
      }
      this.getOwnerComponent().getRouter().navTo("RouteHostel");
    },

    clearLoginSession: function () {
      const oComponent = this.getOwnerComponent();
      const oLoginModel = oComponent.getModel("LoginModel");
      oComponent.getModel("UIModel")?.setProperty("/isLoggedIn", false);

      if (oLoginModel) {
        oLoginModel.setProperty("/isLoggedIn", false);
        [
          "EmployeeID", "UserID", "UserName", "EmployeeName", "Role", "Type", "BranchCode",
          "Salutation", "EmailID", "STDCode", "MobileNo", "Gender", "Country", "State", "City",
          "Address", "DateofBirth", "FileContent", "Photo"
        ].forEach((sField) => oLoginModel.setProperty("/" + sField, ""));
      }

      const oCore = sap.ui.getCore();
      const oEmptyHostelModel = new JSONModel({});
      oComponent.setModel(oEmptyHostelModel, "HostelModel");
      oCore.setModel(oEmptyHostelModel, "HostelModel");
      oComponent.setModel(new JSONModel({}), "UserModel");
      oCore.setModel(null, "profileData");
      oCore.setModel(null, "LoginModel");

      ["isLoggedIn", "_x9A1p", "_k7LmQ", "_aB39X", "_mN72P"].forEach((sKey) => localStorage.removeItem(sKey));
    },


    initializeLoginModel: function () {
      let oLoginModel = this.getOwnerComponent().getModel("LoginModel");
        if (!oLoginModel) {
          oLoginModel = new JSONModel({
          // Database connection
          url: "https://rest.kalpavrikshatechnologies.com/stayvriksha/",
          headers: {
            name: "$2a$12$LC.eHGIEwcbEWhpi9gEA.umh8Psgnlva2aGfFlZLuMtPFjrMDwSui",
            password: "$2a$12$By8zKifvRcfxTbabZJ5ssOsheOLdAxA2p6/pdaNvv1xy1aHucPm0u",
            "Content-Type": "application/json"
          },
          isRadioVisible: false
        });
        this.getOwnerComponent().setModel(oLoginModel, "LoginModel");
      }
      sap.ui.getCore().setModel(oLoginModel, "LoginModel");
    },
    commonLoginFunction: async function (value) {
      const isLoggedIn = localStorage.getItem("isLoggedIn");
      this.getView().getModel("UIModel").setProperty("/isLoggedIn", isLoggedIn === "true");
      // Check local login session
      if (isLoggedIn !== "true") {
        this.getRouter().navTo("RouteHostel");
        return false;
      }

      try {
        // Open Busy Dialog
        if (this.openBusyDialog) this.openBusyDialog();

        // Initialize Login Model
        this.initializeLoginModel();

        // Get Local Storage Data
        const sEncodedEmployeeID = localStorage.getItem("_aB39X");
        const sEncodedEmployeeName = localStorage.getItem("_mN72P");

        // Validate Local Storage
        if (!sEncodedEmployeeID || !sEncodedEmployeeName) {
          this.closeBusyDialog();
          this.getRouter().navTo("RouteHostel");
          return false;
        }

        let sEmployeeID = "";
        let sEmployeeName = "";

        // Decode Base64 Safely
        try {
          sEmployeeID = atob(sEncodedEmployeeID);
          sEmployeeName = atob(sEncodedEmployeeName);
        } catch (e) {
          localStorage.clear();
          this.closeBusyDialog();
          sap.m.MessageToast.show("Session Invalid");
          this.getRouter().navTo("RouteHostel");
          return false;
        }

        // Get Encrypted Values
        const sEncryptedEmployeeID = localStorage.getItem("_x9A1p");
        const sEncryptedEmployeeName = localStorage.getItem("_k7LmQ");

        // Validate Encrypted Values
        if (!sEncryptedEmployeeID || !sEncryptedEmployeeName) {
          localStorage.clear();
          this.closeBusyDialog();
          sap.m.MessageToast.show("Session Invalid");
          this.getRouter().navTo("RouteHostel");
          return false;
        }

        // Compare bcrypt values
        const bEmployeeIDMatch = dcodeIO.bcrypt.compareSync(sEmployeeID, sEncryptedEmployeeID);

        const bEmployeeNameMatch = dcodeIO.bcrypt.compareSync(sEmployeeName, sEncryptedEmployeeName);

        // Invalid Session
        if (!bEmployeeIDMatch || !bEmployeeNameMatch) {
          localStorage.clear();
          this.closeBusyDialog();
          sap.m.MessageToast.show("Session Invalid");
          this.getRouter().navTo("RouteHostel");
          return false;
        }

        // Backend Validation
        const result = await this.ajaxReadWithJQuery("HM_Login", {
          UserID: sEmployeeID,
          UserName: sEmployeeName
        });

        // Validate Response
        if (!result || !result.data || result.data.length === 0) {
          localStorage.clear();
          this.closeBusyDialog();
          this.getRouter().navTo("RouteHostel");
          return false;
        }

        // Get User Object
        const user = result.data;

        // Login Model
        let oLoginModel = this.getOwnerComponent().getModel("LoginModel");

        let oHostelModel = new sap.ui.model.json.JSONModel({});
        this.getOwnerComponent().setModel(oHostelModel, "HostelModel")

        if (!oLoginModel) {
          oLoginModel = new sap.ui.model.json.JSONModel({});
          this.getOwnerComponent().setModel(oLoginModel, "LoginModel");
        }
        sap.ui.getCore().setModel(oLoginModel, "LoginModel");

        // Set User Data
        oLoginModel.setProperty("/EmployeeID", user.UserID || "");
        oLoginModel.setProperty("/UserID", user.UserID || "");
        oLoginModel.setProperty("/Salutation", user.Salutation || "");
        oLoginModel.setProperty("/EmployeeName", user.UserName || "");
        oLoginModel.setProperty("/UserName", user.UserName || "");
        oLoginModel.setProperty("/EmailID", user.EmailID || "");
        oLoginModel.setProperty("/Role", user.Role || "");
        oLoginModel.setProperty("/Subscription_Role", user.Subscription_Role || "");
        oLoginModel.setProperty("/Type", user.Type || "");
        oLoginModel.setProperty("/BranchCode", user.BranchCode || "");
        oLoginModel.setProperty("/STDCode", user.STDCode || "");
        oLoginModel.setProperty("/MobileNo", user.MobileNo || "");
        oLoginModel.setProperty("/Gender", user.Gender || "");
        oLoginModel.setProperty("/GSTIN", user.GSTIN || "");

        oLoginModel.setProperty("/Country", user.Country || "");
        oLoginModel.setProperty("/State", user.State || "");
        oLoginModel.setProperty("/City", user.City || "");
        oLoginModel.setProperty("/Address", user.Address || "");
        oLoginModel.setProperty("/DateofBirth", user.DateOfBirth ? this.Formatter.DateFormat(user.DateOfBirth) : "");
        oLoginModel.setProperty("/FileContent", user.FileContent || "");
        oLoginModel.setProperty("/Photo", user.FileContent ? "data:image/png;base64," + user.FileContent : "");

        this.getView().getModel("UIModel").setProperty("/isLoggedIn", true);

        oHostelModel.setProperty("/UserID", user.UserID);
        oHostelModel.setProperty("/Salutation", user.Salutation);
        oHostelModel.setProperty("/STDCode", user.STDCode || "");
        oHostelModel.setProperty("/Gender", user.Gender || "");
        oHostelModel.setProperty("/DateOfBirth", user.DateOfBirth ? this.Formatter.DateFormat(user.DateOfBirth) : "");
        oHostelModel.setProperty("/FullName", user.UserName || "");
        oHostelModel.setProperty("/CustomerEmail", user.EmailID || "");
        oHostelModel.setProperty("/MobileNo", user.MobileNo || "");
        oHostelModel.setProperty("/Country", user.Country || "");
        oHostelModel.setProperty("/State", user.State || "");
        oHostelModel.setProperty("/City", user.City || "");
        oHostelModel.setProperty("/Address", user.Address || "");

        // If already logged in and opening Login Page
        if (value === "Booking") return true;

        if (isLoggedIn === "true" && value === "LoginPage" || value === "TilePage" || value === "ManageProfile" || value === "SupportDetails") {
          if (value === "ManageProfile") {
            this.getRouter().navTo("RouteManageProfile");
          } else if(value === "SupportDetails" && user.Role !== "Customer") {
            this.getRouter().navTo("RouteSupportDetails");

          } else if (user.Role === "Customer") {
            this.getRouter().navTo("RouteHostel");
          }
          else {
            this.getRouter().navTo("TilePage");
          }
          return true;
        }

        // App Visibility Model
        const oView = this.getView && this.getView();
        const TileModel = this.getView().getModel("TileVisibility")

        // Helper Fail Function
        const fail = () => {
          this.closeBusyDialog();
          this.getRouter().navTo("RouteHostel");
          return false;
        };

        // Validate User
        const userId = oLoginModel.getProperty("/EmployeeID");
        const userName = oLoginModel.getProperty("/EmployeeName");

        if (!userId || !userName) {
          return fail();
        }

        // Tile Permission Check
        if (value && TileModel && value !== "LoginPage" && value !== "TilePage" && value === "ManageProfile") {

          const tileMap = {
            "ManageCustomer": "/ManageCustomer",
            "ManageRooms": "/ManageRooms",
            "ManageBedType": "/ManageBedType",
            "ManageFacility": "/ManageFacility",
            "ManageBranch": "/ManageBranch",
            "ManageAmenities": "/ManageAmenities",
            "ManageInvoice": "/ManageInvoice",
            "ManageCoupon": "/ManageCoupon",
            "ManageStaff": "/ManageStaff",
            "ManageVendor": "/ManageVendor",
            "ManagePaymentDashboard": "/ManagePaymentDashboard",
            "ManageBookingDashboard": "/ManageBookingDashboard",
            "ManageSecurityDeposit": "/ManageSecurityDeposit",
            "ManagePaymentHistory": "/ManagePaymentHistory",
            "ManageCustomerReview": "/ManageCustomerReview",
            "ManageComplainDashboard": "/ManageComplainDashboard",
            "ManageDamage": "/ManageDamage",
            "DamageDashboard": "/DamageDashboard"
          };

          const modelPath = tileMap[value];

          // Access Denied
          if (modelPath && TileModel.getProperty(modelPath) === "0") {
            return fail();
          }
        }

        return true;

      } catch (error) {
        localStorage.clear();
        this.closeBusyDialog();
        this.getRouter().navTo("RouteHostel");
        return false;
      }
    },

    // @BaseController.js  —  TOUR GUIDE section(v6)

    // ─── TOUR: Public API ─────────────────────────────────────────────────────────
    initUniversalTour: function (aSteps) {
      this._aTourSteps = (aSteps || []).slice();
      this._iTourIndex = 0;
      this._oAutoOpenedFooterSection = null;
      this._captureTourScroll();
      this._oTourCurrentAnchor = null;
      this._fnTourReposition = this._onTourReposition.bind(this);
      window.addEventListener("scroll", this._fnTourReposition, true);
      window.addEventListener("resize", this._fnTourReposition);
      document.body.classList.add("sapUiTourOverlayActive");
      this._showTourStep(0);
    },

    // ─── TOUR: Core step renderer ─────────────────────────────────────────────────
    _showTourStep: function (iIndex) {
      var that = this;
      var aSteps = this._aTourSteps;

      if (!aSteps || iIndex >= aSteps.length) {
        this._cleanupTour();
        return;
      }

      var oStepData = aSteps[iIndex];
      var oComponent = this.getOwnerComponent();
      var oBundle = this.getView().getModel("i18n").getResourceBundle();

      if (!this._oGuideModel) {
        this._oGuideModel = oComponent.getModel("guideModel");
        if (!this._oGuideModel) {
          this._oGuideModel = new sap.ui.model.json.JSONModel();
          oComponent.setModel(this._oGuideModel, "guideModel");
        }
      }

      this._oGuideModel.setData({
        currentStep: {
          title: oStepData.title || "",
          description: oStepData.description || "",
          media: oStepData.media || "",
          stepText: oBundle.getText("tour_stepText", [iIndex + 1, aSteps.length])
        },
        isLast: iIndex === aSteps.length - 1
      });

      var oAnchor = this.getView().byId(oStepData.ui5Id);
      if (!oAnchor) {
        this.onNextTourStep();
        return;
      }

      // On mobile/tablet the TilePage footer links sit inside collapsed
      // accordion sections. Open the target section before measuring or
      // highlighting the anchor, and track it so cleanup can restore the UI.
      this._prepareTourFooterAccordion(oAnchor);

      // If the footer overflow menu we opened is no longer relevant, close it.
      var oOverflowToolbar = this._findOverflowToolbar(oAnchor);
      if (this._oTourOverflowToolbar && oOverflowToolbar !== this._oTourOverflowToolbar) {
        this._closeTourOverflow();
      }
      if (oOverflowToolbar) { oAnchor._bTourOverflow = true; }

      var fnOpen = function () {
        if (!that._oGuidePopover) {
          that.loadFragment({
            name: "sap.ui.com.project1.fragment.GuidePopover"
          }).then(function (oPopover) {
            that._oGuidePopover = oPopover;
            oPopover.addEventDelegate({
              onkeydown: function (oEvent) {
                if (oEvent.key === "Escape" || oEvent.keyCode === 27) {
                  oEvent.preventDefault();
                  oEvent.stopPropagation();
                  that._cleanupTour();
                }
              }
            });
            that.getView().addDependent(oPopover);
            sap.ui.getCore().applyChanges();
            that._openStep(oPopover, oAnchor);
          });
        } else {
          that._openStep(that._oGuidePopover, oAnchor);
        }
      };

      if (oAnchor.getDomRef()) {
        fnOpen();
        return;
      }

      // Hide the currently open popover so the new step's text is not shown at
      // the previous step's position while we wait for this control to render.
      if (this._oGuidePopover) {
        this._setPopoverVisible(this._oGuidePopover, false);
      }

      // Control may be parked in an OverflowToolbar menu (footer buttons on
      // narrow screens). Open that menu, then retry this same step.
      if (this._openTourOverflowFor(oAnchor)) {
        return;
      }

      var oDelegate = {
        onAfterRendering: function () {
          oAnchor.removeEventDelegate(oDelegate);
          fnOpen();
        }
      };
      oAnchor.addEventDelegate(oDelegate);
    },


    // ─── TOUR: Open + position a step ─────────────────────────────────────────────
    _openStep: function (oPopover, oAnchor) {
      var that = this;
      var vw = window.innerWidth || document.documentElement.clientWidth;
      var bMobile = (vw < 600);

      oPopover.setModel(this._oGuideModel, "guideModel");
      this._setPopoverVisible(oPopover, false);

      var fnProceed = function () {
        that._highlightElement(oAnchor);
        if (bMobile) {
          that._openMobileStep(oPopover, oAnchor);
        } else {
          that._openDesktopStep(oPopover, oAnchor);
        }
      };

      if (oPopover.isOpen()) {
        oPopover.attachEventOnce("afterClose", fnProceed);
        oPopover.close();
      } else {
        fnProceed();
      }
    },

    // ─── TOUR: TilePage footer mobile accordion handling ─────────────────────────
    _isMobileFooterAccordion: function () {
      return !window.matchMedia || window.matchMedia("(max-width: 1099px)").matches;
    },

    _findTourFooterAccordion: function (oControl) {
      var oDom = oControl && oControl.getDomRef && oControl.getDomRef();
      if (!oDom || !oDom.closest) { return null; }
      var oSection = oDom.closest(".tpft-section");
      if (!oSection || !oSection.querySelector(".tpft-list")) { return null; }
      return oSection;
    },

    _prepareTourFooterAccordion: function (oControl) {
      if (!this._isMobileFooterAccordion()) { return; }

      var oSection = this._findTourFooterAccordion(oControl);

      if (this._oAutoOpenedFooterSection &&
          this._oAutoOpenedFooterSection !== oSection) {
        this._restoreFooterAccordion();
      }

      if (!oSection || oSection.classList.contains("tpft-open")) { return; }

      oSection.classList.add("tpft-open");
      var oBtn = oSection.querySelector(".tpft-acc-btn");
      if (oBtn) { oBtn.setAttribute("aria-expanded", "true"); }
      this._oAutoOpenedFooterSection = oSection;
    },

    _restoreFooterAccordion: function () {
      var oSection = this._oAutoOpenedFooterSection;
      this._oAutoOpenedFooterSection = null;
      if (!oSection || !oSection.classList.contains("tpft-open")) { return; }
      oSection.classList.remove("tpft-open");
      var oBtn = oSection.querySelector(".tpft-acc-btn");
      if (oBtn) { oBtn.setAttribute("aria-expanded", "false"); }
    },

    // ─── Shared quicklinks footer: mobile accordion + brand logo click ───────────
    onSvFooterAccRendered: function () {
      this._initQuickFooterLanguagePicker();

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

    _initQuickFooterLanguagePicker: function () {
      if (!sap.ui.Device.system.phone) {
        return;
      }

      var oView = this.getView();

      if (!oView || !oView.findAggregatedObjects) {
        return;
      }

      var aCombos = oView.findAggregatedObjects(true, function (oControl) {
        return oControl.isA && oControl.isA("sap.m.ComboBox") &&
          oControl.hasStyleClass && oControl.hasStyleClass("svQuickLangCombo");
      });

      aCombos.forEach(function (oCombo) {
        if (oCombo._bSvQuickLangBound) {
          return;
        }

        oCombo._bSvQuickLangBound = true;

        oCombo.addEventDelegate({
          onAfterRendering: function () {
            this._preventSvQuickLangKeyboard(oCombo);
          }.bind(this),
          ontap: function () {
            this._openSvQuickLangPopover(oCombo);
          }.bind(this)
        });

        oCombo.open = function () {
          this._openSvQuickLangPopover(oCombo);
          return oCombo;
        }.bind(this);

        this._preventSvQuickLangKeyboard(oCombo);
      }, this);
    },

    _preventSvQuickLangKeyboard: function (oCombo) {
      var oInput = oCombo.getFocusDomRef && oCombo.getFocusDomRef();

      if (!oInput) {
        return;
      }

      oInput.setAttribute("inputmode", "none");
      oInput.readOnly = true;
    },

    _openSvQuickLangPopover: function (oCombo) {
      this._oSvQuickLangActiveCombo = oCombo;

      if (!this._oSvQuickLangPopover) {
        var aLanguages = [
          { key: "en", title: "English" },
          { key: "kn", title: "ಕನ್ನಡ" },
          { key: "hi", title: "हिन्दी" }
        ];

        this._oSvQuickLangPopover = new sap.m.Popover({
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
                press: this._onSvQuickLangSelect.bind(this)
              });

              oItem.addCustomData(new sap.ui.core.CustomData({
                key: "locale",
                value: oLanguage.key
              }));

              return oItem;
            }, this)
          })
        }).addStyleClass("tpftLangPopover");

        this.getView().addDependent(this._oSvQuickLangPopover);
      }

      if (this._oSvQuickLangPopover.isOpen()) {
        if (this._oSvQuickLangActiveCombo === oCombo) {
          return;
        }
        this._oSvQuickLangPopover.close();
      }

      this._oSvQuickLangPopover.openBy(oCombo);
    },

    _onSvQuickLangSelect: function (oEvent) {
      var aCustomData = oEvent.getSource().getCustomData() || [];
      var sLocale = "";
      var oCombo = this._oSvQuickLangActiveCombo;

      aCustomData.forEach(function (oData) {
        if (oData.getKey() === "locale") {
          sLocale = oData.getValue();
        }
      });

      if (this._oSvQuickLangPopover) {
        this._oSvQuickLangPopover.close();
      }

      if (!oCombo || !sLocale) {
        return;
      }

      oCombo.setSelectedKey(sLocale);
      oCombo.fireChange({ selectedKey: sLocale });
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

    // ─── TOUR: is the anchor inside the page footer? ─────────────────────────────
    // Footer controls sit outside the scroll container, or inside the shared
    // tpft footer at the end of the TilePage content. They must never go
    // through the normal center-scroll path; instead scroll to the page end
    // before showing the step. Overflowed footer buttons live inside the
    // toolbar's overflow popover, so treat them the same way.
    _isFooterAnchor: function (oAnchor) {
      if (oAnchor && oAnchor._bTourOverflow) { return true; }
      var oDom = oAnchor && oAnchor.getDomRef && oAnchor.getDomRef();
      return !!(oDom && oDom.closest && (
        oDom.closest(".sapMPageFooter") || oDom.closest(".tpft-footer")
      ));
    },

    _getTourScrollContainer: function (oAnchor) {
      var oDom = oAnchor && oAnchor.getDomRef && oAnchor.getDomRef();
      var oScroll = oDom && oDom.closest && (
        oDom.closest(".sapMPageScrollCont") ||
        oDom.closest(".sapMPageEnableScrolling") ||
        oDom.closest(".sapMScrollCont") ||
        oDom.closest(".sapUiScrollDelegate")
      );
      if (oScroll) { return oScroll; }
      return document.querySelector(".Tilehome > section.sapMPageEnableScrolling") ||
        document.querySelector(".sapMPageScrollCont") ||
        document.querySelector(".sapMPageEnableScrolling");
    },

    // Pin the scroll position to the very end of the page so the footer controls
    // (and their popover) are fully visible before the step opens.
    _scrollTourToEnd: function (oAnchor, fnCallback) {
      var oScroll = this._getTourScrollContainer(oAnchor);
      if (oScroll) {
        var iMax = Math.max((oScroll.scrollHeight || 0) - (oScroll.clientHeight || 0), 0);
        oScroll.scrollTop = iMax;
        if (typeof oScroll.scrollTo === "function") {
          oScroll.scrollTo({ top: iMax, behavior: "instant" });
        }
      } else {
        var iDocH = Math.max(
          document.documentElement.scrollHeight || 0,
          document.body ? document.body.scrollHeight : 0
        );
        if (iDocH) { window.scrollTo(0, iDocH); }
      }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (fnCallback) { fnCallback(); }
        });
      });
    },

    // ─── MOBILE: align the target footer section to the screen bottom ─────────────
    // Footer steps (Setup / Activities / Actions and their links) need the whole
    // section resting on the bottom edge of the viewport, leaving room above for
    // the popover. If the section is taller than the screen, align its top instead.
    _scrollTourSectionToBottom: function (oAnchor, fnCallback) {
      var oAnchorDom = oAnchor && oAnchor.getDomRef && oAnchor.getDomRef();
      var oTarget = this._getTourHighlightDom(oAnchor, oAnchorDom);
      if (oTarget && oTarget.closest &&
          !(oTarget.classList && oTarget.classList.contains("tpft-section"))) {
        var oSection = oTarget.closest(".tpft-section");
        if (oSection) { oTarget = oSection; }
      }
      var oScroll = this._getTourScrollContainer(oAnchor);
      if (!oScroll || !oTarget || !oTarget.getBoundingClientRect) {
        this._scrollTourToEnd(oAnchor, fnCallback);
        return;
      }
      var rC = oScroll.getBoundingClientRect();
      var rT = oTarget.getBoundingClientRect();
      var iMax = Math.max((oScroll.scrollHeight || 0) - (oScroll.clientHeight || 0), 0);
      var iCurrent = oScroll.scrollTop || 0;
      var iDelta;
      if (rT.height >= rC.height - 24) {
        iDelta = rT.top - rC.top - 12;
      } else {
        iDelta = rT.bottom - rC.bottom + 8;
      }
      var iTargetTop = Math.min(Math.max(iCurrent + iDelta, 0), iMax);
      oScroll.scrollTop = iTargetTop;
      if (typeof oScroll.scrollTo === "function") {
        oScroll.scrollTo({ top: iTargetTop, behavior: "instant" });
      }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (fnCallback) { fnCallback(); }
        });
      });
    },

    // ─── TOUR: find the OverflowToolbar that hosts a control (if any) ───────────
    _findOverflowToolbar: function (oControl) {
      var oParent = oControl && oControl.getParent && oControl.getParent();
      while (oParent) {
        if (oParent.isA && oParent.isA("sap.m.OverflowToolbar")) { return oParent; }
        oParent = oParent.getParent && oParent.getParent();
      }
      return null;
    },

    // Locate the generated overflow ("…") button control inside a toolbar.
    _getToolbarOverflowButton: function (oToolbar) {
      if (!oToolbar) { return null; }
      if (typeof oToolbar._getOverflowButton === "function") {
        return oToolbar._getOverflowButton();
      }
      var oDom = oToolbar.getDomRef && oToolbar.getDomRef();
      return oDom && oDom.querySelector(".sapMTBOverflowButton");
    },

    // Open / close the toolbar's overflow popover via UI5 internals. DOM clicks
    // are unreliable because overflowed controls move into a lazily rendered
    // popover, so the control API is used instead.
    _setTourOverflowOpen: function (oToolbar, bOpen) {
      if (!oToolbar || typeof oToolbar._getPopover !== "function") { return false; }
      var oPopover = oToolbar._getPopover();
      if (!oPopover) { return false; }
      if (bOpen) {
        if (!oPopover.isOpen()) {
          var oOverflowBtn = this._getToolbarOverflowButton(oToolbar);
          if (typeof oToolbar._getBestPopoverPlacement === "function") {
            oPopover.setPlacement(oToolbar._getBestPopoverPlacement());
          }
          oPopover.openBy(oOverflowBtn || oToolbar);
        }
      } else if (oPopover.isOpen()) {
        oPopover.close();
      }
      return true;
    },

    // Open the footer overflow menu so a parked button gets a DOM node, then
    // re-render the same step. Returns true when a retry was scheduled.
    _openTourOverflowFor: function (oControl) {
      var oToolbar = this._findOverflowToolbar(oControl);
      if (!oToolbar) { return false; }

      // Only attempt once per step to avoid a retry loop.
      if (this._iOverflowOpenedFor === this._iTourIndex) { return false; }
      this._iOverflowOpenedFor = this._iTourIndex;

      oControl._bTourOverflow = true;
      if (!this._setTourOverflowOpen(oToolbar, true)) { return false; }
      this._oTourOverflowToolbar = oToolbar;

      // Poll until the overflowed control has a DOM node in the opened menu,
      // then render this step anchored to it (max ~2s).
      var that = this;
      var iAttempts = 0;
      var fnRetry = function () {
        if (oControl.getDomRef() || iAttempts >= 8) {
          that._showTourStep(that._iTourIndex);
          return;
        }
        iAttempts++;
        setTimeout(fnRetry, 250);
      };
      setTimeout(fnRetry, 250);
      return true;
    },

    // Close the overflow menu the tour opened (so it does not linger).
    _closeTourOverflow: function () {
      var oToolbar = this._oTourOverflowToolbar;
      this._oTourOverflowToolbar = null;
      this._iOverflowOpenedFor = null;
      if (!oToolbar) { return; }
      try {
        this._setTourOverflowOpen(oToolbar, false);
      } catch (e) { /* ignore */ }
    },

    // ─── MOBILE: open invisible → measure → pin top or bottom → ONE scroll → reveal

    _openMobileStep: function (oPopover, oAnchor) {
      var that = this;
      var MOBILE_POPOVER_GAP = 14;
      var TILE_ZONE = 0.3; // tile top at 30% of viewport

      var vh = window.innerHeight || document.documentElement.clientHeight;

      this._setPopoverVisible(oPopover, false);
      oPopover.setContentWidth("calc(100vw - 40px)");
      oPopover.setOffsetX(0);
      oPopover.setOffsetY(MOBILE_POPOVER_GAP);
      oPopover.setPlacement(sap.m.PlacementType.Bottom);

      var aDom = oAnchor.getDomRef();
      if (!aDom) {
        this._setPopoverVisible(oPopover, true);
        return;
      }

      var oScroll =
        aDom.closest(".sapMPageScrollCont") ||
        aDom.closest(".sapMScrollCont") ||
        aDom.closest(".sapUiScrollDelegate");

      // LAST TWO STEPS SPECIAL CASE (footer tile + footer button):
      // both sit in the page footer, so the default centering-scroll would
      // lift the footer. Route them through the last-step handler instead.
      var bIsLastTwo = (this._iTourIndex >= this._aTourSteps.length - 2);
      if (bIsLastTwo || this._isFooterAnchor(oAnchor)) {
        this._openLastMobileStep(oPopover, oAnchor);
        return;
      }

      // ── Pre-scroll the tile so popover has room below
      var tileRect = aDom.getBoundingClientRect();
      var scrollTopTarget = tileRect.top - vh * TILE_ZONE;

      if (oScroll) {
        oScroll.scrollBy({ top: scrollTopTarget, behavior: "instant" });
      } else {
        window.scrollBy({ top: scrollTopTarget, behavior: "instant" });
      }
      this._positionTourSpotlight();

      // If the page could not scroll this tile up (e.g. it is the last tile in
      // the content), there is no room below for a Bottom popover — only the
      // header would be visible. Jump to the very end of the page first so the
      // last tile (and footer) are fully visible, then anchor above the tile.
      var rectAfterScroll = aDom.getBoundingClientRect();
      var iSpaceBelow = vh - rectAfterScroll.bottom;
      var iSpaceAbove = rectAfterScroll.top;
      if (iSpaceBelow < vh * 0.45 && iSpaceAbove > iSpaceBelow) {
        if (oScroll) {
          oScroll.scrollTo({ top: oScroll.scrollHeight, behavior: "instant" });
        } else {
          var iDocH = document.documentElement.scrollHeight || document.body.scrollHeight;
          window.scrollTo({ top: iDocH, behavior: "instant" });
        }
        this._positionTourSpotlight();
        this._forceOpenLastPopover(oPopover, oAnchor);
        return;
      }

      oPopover.attachEventOnce("afterOpen", function () {
        var oDom = oPopover.getDomRef();
        if (oDom) {
          var oScrollCont = oDom.querySelector(".sapMPopoverCont");
          if (oScrollCont) {
            oScrollCont.style.height = "";
            oScrollCont.style.maxHeight = "";
            oScrollCont.style.overflow = "visible";
          }
        }
        that._positionTourSpotlight();
        that._setPopoverVisible(oPopover, true);
      });

      oPopover.openBy(oAnchor);

      setTimeout(function () {
        that._setPopoverVisible(oPopover, true);
      }, 1000);
    },

    _openLastMobileStep: function (oPopover, oAnchor) {
      var that = this;
      var fnOpen = function () {
        that._scrollTourSectionToBottom(oAnchor, function () {
          that._forceOpenLastPopover(oPopover, oAnchor);
        });
      };

      // Close popover first if open
      if (oPopover.isOpen()) {
        oPopover.attachEventOnce("afterClose", fnOpen);
        oPopover.close();
      } else {
        fnOpen();
      }
    },

    _forceOpenLastPopover: function (oPopover, oAnchor) {
      var that = this;
      var vw = window.innerWidth || document.documentElement.clientWidth;
      var bMobile = (vw < 600);
      var MOBILE_POPOVER_GAP = 14;

      var aDom = oAnchor.getDomRef();
      if (!aDom) { return; }

      oPopover.setPlacement(sap.m.PlacementType.Top);
      if (bMobile) {
        oPopover.setContentWidth("calc(100vw - 40px)");
      }
      oPopover.setOffsetX(0);
      oPopover.setOffsetY(bMobile ? -MOBILE_POPOVER_GAP : -8);
      this._setPopoverVisible(oPopover, false);

      oPopover.attachEventOnce("afterOpen", function () {
        var oDom = oPopover.getDomRef();
        if (oDom) {
          that._positionTourSpotlight();
          that._setPopoverVisible(oPopover, true);
        }
      });

      this._positionTourSpotlight();

      oPopover.openBy(oAnchor);
    },

    // ─── Helper: scroll container by delta, then callback ────────────────────────
    _scrollBy: function (oDomRef, iDelta, fnCallback) {
      var oScrollNode =
        oDomRef.closest(".sapMPageScrollCont") ||
        oDomRef.closest(".sapMScrollCont") ||
        oDomRef.closest(".sapUiScrollDelegate");

      if (oScrollNode) {
        oScrollNode.scrollBy({ top: iDelta, behavior: "smooth" });
      } else {
        window.scrollBy({ top: iDelta, behavior: "smooth" });
      }

      setTimeout(function () {
        requestAnimationFrame(function () {
          if (fnCallback) { fnCallback(); }
        });
      }, 420);
    },

    // ─── DESKTOP: scroll-settle-then-open ────────────────────────────────────────
    _openDesktopStep: function (oPopover, oAnchor) {
      var that = this;

      // FOOTER / LAST STEP: place the popover on Top after scrolling the page
      // to its end, so the footer control is fully visible and the popover
      // does not get trapped above the viewport. The normal desktop flow
      // would center-scroll via scrollIntoView, which can lift the footer
      // upward or leave it off-screen for the last Language step.
      var bIsLast = (this._iTourIndex === this._aTourSteps.length - 1);
      if (bIsLast || this._isFooterAnchor(oAnchor)) {
        oPopover.setContentWidth("360px");
        this._scrollTourToEnd(oAnchor, function () {
          that._forceOpenLastPopover(oPopover, oAnchor);
        });
        return;
      }

      oPopover.setContentWidth("360px");
      oPopover.setOffsetX(0);
      oPopover.setOffsetY(0);

      var sBest = this._getBestPlacement(oAnchor, 360);
      var GAP = 12;
      oPopover.setPlacement(sBest);
      if (sBest === sap.m.PlacementType.Right) { oPopover.setOffsetX(GAP); }
      if (sBest === sap.m.PlacementType.Left) { oPopover.setOffsetX(-GAP); }
      if (sBest === sap.m.PlacementType.Bottom) { oPopover.setOffsetY(GAP); }
      if (sBest === sap.m.PlacementType.Top) { oPopover.setOffsetY(-GAP); }

      oPopover.attachEventOnce("afterOpen", function () {
        that._positionTourSpotlight();
        that._setPopoverVisible(oPopover, true);
      });

      this._scrollToAnchor(oAnchor, function () {
        that._positionTourSpotlight();
        requestAnimationFrame(function () {
          setTimeout(function () {
            requestAnimationFrame(function () {
              that._positionTourSpotlight();
              oPopover.openBy(oAnchor);
            });
          }, 100);
        });
      });

      setTimeout(function () {
        that._setPopoverVisible(oPopover, true);
      }, 600);
    },

    // ─── TOUR: Show / hide popover ────────────────────────────────────────────────
    _setPopoverVisible: function (oPopover, bVisible) {
      var oDom = oPopover.getDomRef();
      if (oDom) {
        if (bVisible) {
          oDom.classList.remove("tourPopoverHidden");
        } else {
          oDom.classList.add("tourPopoverHidden");
        }
      }
      oPopover._bTourHidden = !bVisible;

      // Keep keyboard focus on the primary (Next / Finish) button so pressing
      // Enter advances the tour without needing a click.
      if (bVisible) {
        setTimeout(function () {
          if (!oPopover.isOpen()) { return; }
          var oFooter = oPopover.getFooter && oPopover.getFooter();
          var aRight = oFooter && oFooter.getContentRight && oFooter.getContentRight();
          var oNextBtn = aRight && aRight.length ? aRight[aRight.length - 1] : null;
          if (oNextBtn && oNextBtn.focus && oNextBtn.getDomRef()) {
            oNextBtn.focus();
            return;
          }
          var oPopoverDom = oPopover.getDomRef();
          var oBtnDom = oPopoverDom && (
            oPopoverDom.querySelector(".tourGuideFooter .sapMBarRight .sapMBtn") ||
            oPopoverDom.querySelector(".sapMBarRight .sapMBtn")
          );
          if (oBtnDom) { oBtnDom.focus(); }
        }, 0);
      }
    },

    // ─── TOUR: Scroll anchor to center (desktop) ─────────────────────────────────
    _scrollToAnchor: function (oAnchor, fnCallback) {
      var oDomRef = oAnchor.getDomRef();
      if (!oDomRef) { fnCallback(); return; }

      var oScrollNode =
        oDomRef.closest(".sapMPageScrollCont") ||
        oDomRef.closest(".sapMScrollCont") ||
        oDomRef.closest(".sapUiScrollDelegate");

      var bNeedsScroll = false;

      if (oScrollNode) {
        var nodeRect = oDomRef.getBoundingClientRect();
        var scrollRect = oScrollNode.getBoundingClientRect();
        if (nodeRect.top < scrollRect.top || nodeRect.bottom > scrollRect.bottom) {
          bNeedsScroll = true;
          oScrollNode.scrollBy({
            top: nodeRect.top - scrollRect.top -
              (scrollRect.height / 2) + (nodeRect.height / 2),
            behavior: "smooth"
          });
        }
      } else {
        bNeedsScroll = true;
        oDomRef.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      }

      if (bNeedsScroll) {
        setTimeout(function () {
          requestAnimationFrame(function () {
            requestAnimationFrame(fnCallback);
          });
        }, 350);
      } else {
        requestAnimationFrame(fnCallback);
      }
    },

    // ─── TOUR: Best placement (desktop) ──────────────────────────────────────────
    _getBestPlacement: function (oAnchor, pw) {
      var oDom = oAnchor && oAnchor.getDomRef && oAnchor.getDomRef();
      if (!oDom) { return sap.m.PlacementType.PreferredBottomOrFlip; }

      var vw = window.innerWidth || document.documentElement.clientWidth;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var r = oDom.getBoundingClientRect();
      var m = 16;

      if (vw < 600) { return sap.m.PlacementType.Bottom; }
      if (vw - r.right >= pw + m) { return sap.m.PlacementType.Right; }
      if (r.left >= pw + m) { return sap.m.PlacementType.Left; }

      return (vh - r.bottom) >= r.top
        ? sap.m.PlacementType.PreferredBottomOrFlip
        : sap.m.PlacementType.PreferredTopOrFlip;
    },

    // ─── TOUR: Highlight (position the spotlight cut-out over the control) ─────
    _highlightElement: function (oControl) {
      document.querySelectorAll(".sapUiTourHighlight").forEach(function (el) {
        el.classList.remove("sapUiTourHighlight");
      });
      this._oTourCurrentAnchor = oControl || null;
      var oDomRef = oControl && oControl.getDomRef && oControl.getDomRef();
      var oHighlightDom = this._getTourHighlightDom(oControl, oDomRef);
      if (oHighlightDom) {
        oHighlightDom.classList.add("sapUiTourHighlight");
      }
      this._oTourHighlightDom = oHighlightDom || null;
      this._positionTourSpotlight();
    },

    // Resolve the spotlight target for the current step. A step may declare a
    // CSS highlightSelector (for example ".tpft-section") to cover a larger
    // ancestor container instead of only the anchor control.
    _getTourHighlightDom: function (oControl, oDomRef) {
      if (!oDomRef || !oDomRef.closest) { return oDomRef; }
      var oStep = this._aTourSteps && this._aTourSteps[this._iTourIndex];
      var sSelector = oStep && oStep.highlightSelector;
      if (sSelector) {
        var oTarget = oDomRef.closest(sSelector);
        if (oTarget) { return oTarget; }
      }
      // Fallback: heading anchors are the rendered `.tpft-acc-btn` node itself
      // (the sap.ui.core.HTML control puts its id on the button). Always
      // highlight the surrounding footer section so its link list is included.
      var bHeadingButton = (oDomRef.classList && oDomRef.classList.contains("tpft-acc-btn")) ||
        (oDomRef.closest && !!oDomRef.closest(".tpft-acc-btn")) ||
        (oDomRef.querySelector && !!oDomRef.querySelector(".tpft-acc-btn"));
      if (bHeadingButton) {
        var oHeadingSection = oDomRef.closest(".tpft-section");
        if (oHeadingSection) { return oHeadingSection; }
      }
      return oDomRef;
    },

    // Size/position the spotlight rect to the active control's bounding box
    _positionTourSpotlight: function () {
      var oSpot = this._getTourSpotlight();
      var oControl = this._oTourCurrentAnchor;
      if (!oControl) {
        oSpot.style.display = "none";
        return;
      }
      var oDomRef = this._oTourHighlightDom || (oControl.getDomRef && oControl.getDomRef());
      if (!oDomRef) {
        oSpot.style.display = "none";
        return;
      }
      var r = oDomRef.getBoundingClientRect();
      var bTile = oDomRef.classList.contains("sapMGT") || oDomRef.classList.contains("glassTile");
      var pad = bTile ? 14 : 8;
      var radius = bTile ? 28 : 10;
      var vw = window.innerWidth || document.documentElement.clientWidth;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var left = Math.max(0, r.left - pad);
      var top = Math.max(0, r.top - pad);
      oSpot.style.display = "block";
      oSpot.style.left = left + "px";
      oSpot.style.top = top + "px";
      oSpot.style.width = Math.min(vw - left, r.width + pad * 2) + "px";
      oSpot.style.height = Math.min(vh - top, r.height + pad * 2) + "px";
      oSpot.style.borderRadius = radius + "px";
    },

    // Lazily create / fetch the single spotlight element at the body root
    _getTourSpotlight: function () {
      if (!this._oTourSpotlight) {
        this._oTourSpotlight = document.getElementById("tourSpotlight");
        if (!this._oTourSpotlight) {
          this._oTourSpotlight = document.createElement("div");
          this._oTourSpotlight.id = "tourSpotlight";
          document.body.appendChild(this._oTourSpotlight);
        }
      }
      return this._oTourSpotlight;
    },

    // Keep the cut-out glued to the control while the page scrolls / resizes
    _onTourReposition: function () {
      if (!this._aTourSteps || !this._aTourSteps.length) { return; }
      this._positionTourSpotlight();
    },

    // ─── TOUR: Cleanup ────────────────────────────────────────────────────────────
    _cleanupTour: function () {
      document.body.classList.remove("sapUiTourOverlayActive");
      this._restoreFooterAccordion();
      this._oTourHighlightDom = null;
      document.querySelectorAll(".sapUiTourHighlight").forEach(function (el) {
        el.classList.remove("sapUiTourHighlight");
      });
      if (this._oTourSpotlight) {
        this._oTourSpotlight.style.display = "none";
      }
      this._closeTourOverflow();
      this._oTourCurrentAnchor = null;
      if (this._fnTourReposition) {
        window.removeEventListener("scroll", this._fnTourReposition, true);
        window.removeEventListener("resize", this._fnTourReposition);
        this._fnTourReposition = null;
      }
      this._iTourIndex = 0;
      this._aTourSteps = [];
      if (this._oGuidePopover && this._oGuidePopover.isOpen()) {
        this._setPopoverVisible(this._oGuidePopover, true);
        this._oGuidePopover.close();
      }
      this._restoreTourScroll();
    },

    // ─── TOUR: remember / restore scroll so the page (and the footer) go back ──
    _captureTourScroll: function () {
      var oCont = document.querySelector(".sapMPageScrollCont");
      this._oTourScrollState = {
        container: oCont ? oCont.scrollTop : 0,
        window: window.pageYOffset || document.documentElement.scrollTop || 0
      };
    },

    _restoreTourScroll: function () {
      var state = this._oTourScrollState;
      this._oTourScrollState = null;
      if (!state) { return; }
      var oCont = document.querySelector(".sapMPageScrollCont");
      if (oCont) { oCont.scrollTop = state.container; }
      if (state.window) { window.scrollTo(0, state.window); }
    },

    // ─── TOUR: Button handlers ────────────────────────────────────────────────────
    onNextTourStep: function () {
      this._iTourIndex = (this._iTourIndex || 0) + 1;
      if (this._iTourIndex >= this._aTourSteps.length) {
        this._cleanupTour();
        return;
      }
      this._showTourStep(this._iTourIndex);
    },

    onSkipTour: function () {
      this._cleanupTour();
    },

    onBeforePopoverClose: function (oEvent) {
      var sReason = oEvent.getParameter("reason");
      if (sReason !== "ClosedByAPI" && this._aTourSteps && this._aTourSteps.length > 0) {
        oEvent.preventDefault();
      }
    },

     getStyledGroupHeader: function (oGroup) {

        if (!oGroup) {
            return new sap.m.GroupHeaderListItem({
                title: ""
            });
        }

        const defaultStyle = {
            background: "#00b6c6",
            textColor: "#f8f3f3"
        };

        const oHeader = new sap.m.GroupHeaderListItem({
            title: oGroup.key
        });

        oHeader.addEventDelegate({
            onAfterRendering: function () {
                this.$().css({
                    "background": defaultStyle.background,
                    "color": defaultStyle.textColor
                });
            }
        }, oHeader);

        return oHeader;
    },
   _forceCloseAllBusyDialogs: function () {

    try {
        // Close sap.m.BusyDialog
        if (sap.ui.core.Element.registry) {

            sap.ui.core.Element.registry.forEach(function (oControl) {

                if (
                    oControl &&
                    oControl.isA &&
                    oControl.isA("sap.m.BusyDialog")
                ) {
                    oControl.close();
                }

            });
        }
        // Home page Busy state
        var oHome = this.byId && this.byId("idHome");

        if (oHome && oHome.setBusy) {
            oHome.setBusy(false);
        }

        // Reset booking state
        this._bBusyFromBooking = false;

    } catch (e) {

        console.warn(
            "Error while closing busy indicators:",
            e
        );
    }
},
  })
});
