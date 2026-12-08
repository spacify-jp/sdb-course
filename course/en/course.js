// English course outline: "Satellite Data Business: An Introduction".
// Chapters 1-2 have English chapter files. Chapters without `file` are shown as "coming soon".
// keywords are the syllabus keywords (the terms themselves), in English.
window.COURSE = {
  lang: "en",
  unit: "Chapter",
  title: "Satellite Data Business: An Introduction",
  subtitle: "Independent course · Satellite to Decision",
  lead: "Learn the basics of using satellite data in business, from the history of space and satellite orbits to sensors, markets, law and data platforms. Chapters 1–2, the glossary and the 10-question check are free in English; the later chapters are in preparation in English.",
  disclaimer: "<b>This is an independent course.</b> It is made by Satellite to Decision (run by Spacify LLC, Japan). It is based on the syllabus of Japan's Satellite Data Business Certification (January 20, 2026 edition), but it is not affiliated with the certification's organizer and is not official material. The certification exam itself is held in Japanese. Facts are as of the time of writing. For the latest information, see the <a href=\"https://sdba-kentei.studio.site/\" target=\"_blank\" rel=\"noopener\">official certification site (Japanese)</a>.",
  site: {
    operator: "Satellite to Decision",
    officialUrl: "https://sdba-kentei.studio.site/",
    contact: "../feedback/",
    policyDate: "December 8, 2026"
  },
  pace: {sec: 72, text: "The real exam has about 50 questions in 60 minutes, so about 72 seconds per question."},
  subjects: [
    { no: 1, title: "History and current trends", goal: "Explain in your own words how space development has progressed" },
    { no: 2, title: "What satellites are", goal: "Explain what satellites are and how they move" },
    { no: 3, title: "Earth observation satellites and their data", goal: "Explain what Earth observation satellites measure, how they measure it, and how the data reaches users" },
    { no: 4, title: "Value to society", goal: "Show with examples where satellite data helps in daily life and society" },
    { no: 5, title: "Business environment", goal: "Explain how the business works for those who sell and those who use satellite data" },
    { no: 6, title: "Law and platforms", goal: "Explain the laws that apply to satellite data and where to get the data" }
  ],
  chapters: [
    { id: "ch01", no: 1, subject: 1, title: "History of Space Development and Current Trends", file: "chapters/ch01.js",
      sections: ["The start of space development and the history of Japan's space agencies", "The roles of national space agencies, and the agencies that distribute data", "UN space rules and international cooperation on the ISS", "Practical use of Earth observation, and the spread of free data", "From building to buying: governments purchase services from the private sector", "Japan's space policy and laws, and public-private partnership schemes", "Small satellites, satellite constellations, and how they are launched", "Launch costs, and launch delays and failures"],
      keywords: ["National space agencies", "ISS", "International cooperation", "Defense", "Public-private partnership", "Small satellite", "Satellite constellation", "Launch cost"] },

    { id: "ch02", no: 2, subject: 2, title: "Types of Satellites and Their Orbits", file: "chapters/ch02.js",
      sections: ["What satellites are for (observation, weather, communications)", "Orbits by altitude (LEO, MEO, GEO)", "Orbital inclination and sun-synchronous orbit", "Navigation satellites and the orbit of Michibiki", "Spatial resolution and swath width depend on altitude and mode", "Telling the repeat cycle from the revisit time", "Space debris and the rules for using orbits", "Space situational awareness and the effect on the night sky"],
      keywords: ["Weather satellite", "Communications satellite", "Earth observation satellite", "Low Earth orbit (LEO)", "Medium Earth orbit (MEO)", "Geostationary orbit (GEO)", "Sun-synchronous orbit (SSO)", "Near-repeat orbit", "Spatial resolution", "Temporal resolution (revisit time)", "Space debris"] },

    { id: "ch03", no: 3, subject: 2, title: "How Satellites Work, Are Developed and Are Operated",
      sections: ["Taking a satellite apart: the roles of the bus and the payload", "Mission design, working back from how many years it must last", "Why building a satellite is expensive and slow", "Development through design phases and reviews", "Rideshares and how small satellites are launched", "Essential pre-launch tests and facilities", "Mission control from just after launch to routine operations", "Orbit maintenance, collision avoidance, failures and end of operations", "Ground stations and networks that support satellites from the ground"],
      keywords: ["Rideshare"] },

    { id: "ch04", no: 4, subject: 3, title: "Remote Sensing and How Sensors Work",
      sections: ["What it means to measure from a distance", "Sorting visible light, infrared and microwaves by wavelength", "Wavelengths that pass through the atmosphere: atmospheric windows", "Each material reflects differently, and NDVI", "Receiving sunlight, or sending out your own radio waves", "Sensors that receive light, from panchromatic to hyperspectral", "Sensors build images by sweeping across the ground", "SAR shines radio waves from an angle to the side and measures the echoes", "Spatial, spectral, radiometric and temporal resolution"],
      keywords: ["Remote sensing", "Electromagnetic waves", "Visible light", "Infrared", "Microwaves", "Passive sensor", "Active sensor", "Optical sensor", "Near-infrared sensor", "Thermal infrared sensor", "SAR sensor", "Microwave radiometer", "Hyperspectral", "Band"] },

    { id: "ch05", no: 5, subject: 3, title: "Types and Characteristics of Satellite Data", skill: "Choose satellite data that fits the purpose, based on the differences between optical and SAR and the trade-offs among detail, coverage and frequency",
      sections: ["Optical and SAR: two kinds of satellite data", "Optical images are daytime photos", "SAR is a flashlight in the dark", "Measuring ground movement with interferometric SAR", "L-band for mountains; any wavelength for cities", "Detail and coverage are a trade-off", "How often you can image depends on swath and number of satellites", "You can look back in time, but only if it was imaged"],
      keywords: ["Swath width", "Altitude"] },

    { id: "ch06", no: 6, subject: 3, title: "Preprocessing Observation Data, and Its Limits and Possibilities",
      sections: ["How far the data you receive has been processed", "Radiometric correction: turning sensor values into physical brightness", "Geometric correction and orthorectification to fix position errors", "Elevation data (DEM) and orthorectification", "Atmospheric correction to remove the atmosphere's effects", "Correcting terrain distortion and speckle in SAR images", "Compositing and mosaicking to make cloud-free images", "Analysis-ready data (ARD) and change detection", "What satellite data can and cannot do"],
      keywords: ["Processing level", "Geometric correction", "Orthorectification", "Atmospheric correction", "Slope correction"] },

    { id: "ch07", no: 7, subject: 4, title: "Value to Society and Use Cases",
      sections: ["Where satellite data is starting to be used", "Food and agriculture: tracking how crops are growing", "Forestry and fisheries: patrolling wide mountains and seas", "National security and maritime domain awareness", "Aging infrastructure and the shortage of inspectors", "Supporting insurance and economic analysis with satellite estimates", "Monitoring forest and ocean environments across borders", "Measuring global warming, climate change and progress on the SDGs", "International cooperation on observations for disaster response, and handling rapid reports"],
      keywords: ["Social challenges", "Food security", "National security", "Infrastructure", "Aging infrastructure", "Declining birthrate and aging population", "Disaster response", "Insurance", "Economic activity", "Environmental issues", "Deforestation", "Marine pollution", "Global warming", "Climate change"] },

    { id: "ch08", no: 8, subject: 5, title: "Structure and Market of the Space Industry",
      sections: ["Build, launch, receive, use: the flow of the space business", "Satellite makers, and small-satellite companies that also operate them", "Launch services that carry satellites on rockets", "Receiving on the ground, and satellite broadcasting as an older business", "The companies and agencies that supply observation data", "The size of Japan's space industry and the government's targets", "Reading and comparing global market figures", "Government support: the Space Strategy Fund and SBIR", "Support at the idea stage and from regions, and the industry ahead"],
      keywords: ["Space industry", "Satellite manufacturing", "Launch services", "Ground segment", "Ground station", "Satellite broadcasting", "Support programs"] },

    { id: "ch09", no: 9, subject: 5, title: "Business Models and Pricing in the Satellite Data Business",
      sections: ["What kinds of services are sold with satellite data", "Choosing between free open data and paid data", "Capture, analyze, deliver, use: ways to earn money, with examples", "Japanese SAR operators that also do analysis, and change detection", "Combining satellite data with other data", "What drives prices, and how to read a quote", "What sellers' costs consist of, and business challenges", "Advanced: building a satellite data business by forming and testing hypotheses"],
      keywords: ["Data fusion"] },

    { id: "ch10", no: 10, subject: 6, title: "Laws on Space and Satellite Data",
      sections: ["The foundation of space rules: international law and the Outer Space Treaty", "The Rescue Agreement and the Liability Convention: what states promise when accidents happen", "The Registration Convention, the Moon Agreement, and the four treaties Japan has joined", "The Basic Space Act, the Basic Plan on Space Policy, and Japan's space policy system", "The Space Activities Act: licenses for launches and satellite management", "Liability under the Space Activities Act, and the 2026 amendment", "The Remote Sensing Data Act: licenses to use observation sensors", "Certification for handling satellite remote sensing records, and rules for passing them on"],
      keywords: ["International law", "Outer Space Treaty", "Rescue Agreement", "Liability Convention", "Moon Agreement", "Domestic law", "Basic Space Act", "Basic Plan on Space Policy", "Space Activities Act", "Remote Sensing Data Act"] },

    { id: "ch11", no: 11, subject: 6, title: "Satellite Data Platforms and Procurement",
      sections: ["Public portals where anyone can use satellite data for free", "Where to buy commercial data, and Japan's data portals", "Analyzing in the cloud without downloading", "Buying past images or ordering new ones", "From ordering new tasking to receiving the image", "Drawing your area of interest", "Terms of use that apply even to free data", "Commercial data licenses, and checks before ordering", "Advanced: computing NDVI from low-cloud images in Google Earth Engine"],
      keywords: ["Satellite data platform", "Archive data", "New tasking", "Fresh data", "Area of interest (AOI)", "License"] }
  ]
};
