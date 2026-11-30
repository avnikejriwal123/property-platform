// What to search for, per listing. One "style" per listing keeps the photos looking like ONE home.
export const PROFILES = {
  indiranagar2bhk: {
    listing_id: "b0000000-0000-4000-8000-000000000009",
    title: "Furnished 2BHK in Indiranagar (Bengaluru, rent ₹45,000)",
    note: "Mid-range modern furnished flat",
    style: ["modern", "contemporary", "apartment", "furnished"],
    avoid: ["luxury", "villa", "mansion", "castle", "pool", "rustic", "vintage", "hotel", "hdr", "storm", "skyline", "cityscape", "night", "sunset", "dark", "downtown"],
    pick: { exterior: 1929118, living: 2732939, kitchen: 8323940 },        // hand-picked from the contact sheet
    wideQueries: ["panorama living room", "360 panorama interior", "wide angle kitchen interior", "panorama bedroom interior", "panoramic interior apartment", "360 room modern interior"],
    slots: {
      exterior: "residential apartment building exterior",
      living: "modern living room interior",
      kitchen: "modern kitchen interior",
      bedroom: "modern bedroom interior",
      bathroom: "modern bathroom interior",
      balcony: "balcony terrace chairs plants",
    },
  },
  hsrstudio: {
    listing_id: "b0000000-0000-4000-8000-000000000101",
    title: "Furnished studio, HSR Layout",
    style: ["modern", "studio", "apartment", "minimalist", "small"],
    avoid: ["luxury", "villa", "mansion", "castle", "pool", "rustic", "vintage", "hotel", "hdr", "storm", "skyline", "cityscape", "night", "sunset", "dark", "downtown"],
    slots: { exterior: "modern apartment building exterior", living: "studio apartment interior", kitchen: "small modern kitchen interior", bedroom: "home office desk interior", bathroom: "modern bathroom interior", balcony: "apartment balcony plants" },
  },
  chhatarpurfarm: {
    listing_id: "b0000000-0000-4000-8000-000000000102",
    title: "5BHK farmhouse, Chhatarpur",
    style: ["farmhouse", "rustic", "country", "wooden", "garden"],
    avoid: ["castle", "hotel", "hdr", "storm", "skyline", "cityscape", "night", "sunset", "dark", "downtown", "snow", "winter"],
    slots: { exterior: "farmhouse exterior garden", living: "rustic living room interior", kitchen: "farmhouse kitchen interior", bedroom: "rustic bedroom interior", bathroom: "bathroom interior stone", garden: "garden lawn trees house" },
  },
  pune3bhk: {
    listing_id: "b0000000-0000-4000-8000-000000000103",
    title: "3BHK apartment, Koregaon Park Pune",
    style: ["modern", "contemporary", "apartment", "elegant"],
    avoid: ["villa", "mansion", "castle", "pool", "rustic", "vintage", "hotel", "hdr", "storm", "skyline", "cityscape", "night", "sunset", "dark", "downtown"],
    slots: { exterior: "residential apartment building exterior", living: "modern living room interior", kitchen: "modern kitchen interior", bedroom: "modern bedroom interior", bathroom: "modern bathroom interior", balcony: "balcony terrace chairs plants" },
  },
};
