sap.ui.define([
	"./UserManual.controller",
	"sap/ui/model/json/JSONModel"
], function (UserManual, JSONModel) {
	"use strict";

	/**
	 * The admin manual is the same page as the customer manual: the same banner,
	 * the same teal index rail with the advertisements, and the same cards. It
	 * only differs in where it is opened from, where its navigation returns to,
	 * and in keeping all advertisements in a single panel, because its index is
	 * long and leaves no room for a second one.
	 */
	return UserManual.extend("sap.ui.com.project1.controller.NewManual", {

		onInit: function () {
			this.getOwnerComponent()
				.getRouter()
				.getRoute("RouteNewManual")
				.attachMatched(this._onRouteMatched, this);

			// Same phone default as the manual: the index starts collapsed so the
			// reader lands on the cards and opens the list from its header. This
			// runs before the view's first render, so the collapsed state is what
			// paints.
			if (this._isSingleColumnLayout()) {
				var oPanel = this.byId("umTocPanel");
				if (oPanel) {
					this._bIndexCollapsedByDefault = true;
					oPanel.setProperty("expanded", false, true);
				}
			}
		},

		/**
		 * Adds the Customer Support section to the admin manual only, placed
		 * before Status & Passwords. Visibility is limited to SuperAdmin.
		 */
		_mergeExtraManualTopics: function (oManualModel) {
			var aTopics = oManualModel.getProperty("/topics") || [];
			var iInsertAt = aTopics.findIndex(function (oTopic) {
				return oTopic && oTopic.titleKey === "topic_statusPasswords_title";
			});

			aTopics.splice(iInsertAt === -1 ? aTopics.length : iInsertAt, 0, {
				titleKey: "topic_customerSupport_title",
				metaKey: "cardMetaDemoPdf",
				descKey: "topic_customerSupport_desc",
				icon: "sap-icon://headset",
				videoUrl: "Videos/CustomerSupport.mp4",
				guideUrl: "CustomerSupport.pdf",
				allowedRoles: ["SuperAdmin"],
				excludeRoles: []
			});

			oManualModel.setProperty("/topics", aTopics);
			return oManualModel;
		},

		/**
		 * This page has always been gated by the shared login check, so the gate
		 * runs first and the manual's own load follows once it passes.
		 */
		_onRouteMatched: async function (oEvent) {
			var bLoggedIn = await this.commonLoginFunction();

			if (!bLoggedIn) {
				return;
			}

			return UserManual.prototype._onRouteMatched.call(this, oEvent);
		},

		/**
		 * One panel, all advertisements: the counts the shared model exposes are
		 * kept because the manual's own bindings may read them, but the carousel
		 * slides over the whole list instead of a parity group.
		 */
		_setupAdvertisementModel: function (aCarouselItems) {
			if (!this.getView()) {
				return;
			}

			var iEvenCount = aCarouselItems.filter(function (oItem) {
				return oItem.positionParity === "Even";
			}).length;

			this.getView().setModel(new JSONModel({
				Advertisements: aCarouselItems,
				EvenAdvertisementCount: iEvenCount,
				OddAdvertisementCount: aCarouselItems.length - iEvenCount,
				currentPage: 0,
				itemsPerPage: 1
			}), "AdvertisementModel");

			// The panel takes space under the index, so the index height is
			// refitted once the pictures have rendered.
			window.setTimeout(function () {
				this._fitToc();
			}.bind(this), 0);

			if (aCarouselItems.length > 1) {
				this._startAdvertisementCarouselAutoSlide();
			} else {
				// A previous visit may have left a loop running for pictures that
				// are no longer there.
				this._stopAdvertisementCarouselAutoSlide();
			}
		},

		_startAdvertisementCarouselAutoSlide: function () {
			var oCarousel = this.byId("AdvertisementCarousel");

			// The carousel is rendered after the first binding pass, so the start
			// waits for it. The attempts are capped so a closed page cannot keep
			// retrying.
			if (!oCarousel || oCarousel.getPages().length <= 1) {
				this._iAdCarouselRetries = (this._iAdCarouselRetries || 0) + 1;

				if (this._iAdCarouselRetries > 40 || !this.getView()) {
					return;
				}

				setTimeout(function () {
					this._startAdvertisementCarouselAutoSlide();
				}.bind(this), 300);
				return;
			}
			this._iAdCarouselRetries = 0;

			// The pictures are rendered by now, so the index is refitted above the
			// panel's final height.
			this._fitToc();

			this._stopAdvertisementCarouselAutoSlide();

			var fnPauseResume = function () {
				this._stopAdvertisementCarouselAutoSlide();

				// Resume after 3 seconds of inactivity
				this._iAdCarouselResumeTimer = setTimeout(function () {
					this._iAdCarouselResumeTimer = null;

					if (oCarousel && !oCarousel.bIsDestroyed && oCarousel.getPages().length > 1) {
						this._startAdvertisementCarouselAutoSlide();
					}
				}.bind(this), 3000);
			}.bind(this);

			// Attach events and store references so they are detached on the next
			// start.
			["touchstart", "mousedown"].forEach(function (sEvent) {
				var fnHandler = fnPauseResume;
				oCarousel.attachBrowserEvent(sEvent, fnHandler);
				this._adCarouselPauseResumeHandlers.push({
					element: oCarousel,
					event: sEvent,
					fn: fnHandler
				});
			}.bind(this));

			this._adCarouselInterval = setInterval(function () {
				if (oCarousel && !oCarousel.bIsDestroyed) {
					oCarousel.next();
				} else {
					this._stopAdvertisementCarouselAutoSlide();
				}
			}.bind(this), 3000);
		},

		onBack: function () {
			this.getOwnerComponent().getRouter().navTo("TilePage");
		},

		/**
		 * Breadcrumb step of the banner. This page is opened from the tile page,
		 * so that is where Home leads.
		 */
		onCrumbHome: function () {
			this.getOwnerComponent().getRouter().navTo("TilePage");
		}
	});
});
