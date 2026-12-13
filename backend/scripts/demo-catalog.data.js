// Demo catalogue for website testing (from Demo_Product_Details.txt).
// Prices are in rupees here; the seed script converts them to paise.
// Images live in a folder laid out like Demo_Product_Images.zip:
//   categories/category1.jpg ... and product1_image1.jpg ...

const categories = [
    {
        key: 1,
        name: "Home Decor",
        slug: "home-decor",
        description: "3D printed vases, planters and coasters that add a modern, handmade touch to living rooms, bedrooms and balconies."
    },
    {
        key: 2,
        name: "Desk & Office Accessories",
        slug: "desk-office-accessories",
        description: "Practical stands and organisers that keep your workspace neat. Designed for phones, headphones, pens and stationery."
    },
    {
        key: 3,
        name: "Lighting",
        slug: "lighting",
        description: "Decorative LED lamps with 3D printed shades, including moon lamps and personalised lithophane photo lamps."
    },
    {
        key: 4,
        name: "Organizers & Utility",
        slug: "organizers-utility",
        description: "Small everyday helpers such as cable clips, wall hooks and custom keychains, printed in strong, long-lasting materials."
    },
    {
        key: 5,
        name: "Toys, Games & Hobby",
        slug: "toys-games-hobby",
        description: "Chess sets, fidget toys and hobby parts for gamers, makers and drone pilots."
    }
];

// materials: slugs of rows in public.materials to link (pla, petg, abs, tpu).
const products = [
    {
        key: 1,
        name: "Spiral Twist Vase",
        category: "home-decor",
        material: "PLA+ (matte finish)",
        materials: ["pla"],
        color: "Teal Green",
        colorOptions: "White, Black, Terracotta",
        quantity: 45,
        oldPrice: 1299,
        newPrice: 899,
        weightGrams: 180,
        dims: { length: 120, width: 120, height: 220 },
        description: "A modern spiral vase with a smooth twisted surface that catches light from every angle. Ideal for dried flowers, pampas grass or as a stand-alone decor piece. Printed in a single continuous layer for a seamless look.",
        specs: [
            ["Dimensions", "120 mm (dia) x 220 mm (H)"],
            ["Weight", "180 g"],
            ["Layer height", "0.2 mm"],
            ["Infill", "Vase mode (single wall) with sealed base"],
            ["Finish", "Matte, light sanding"],
            ["Water use", "Use a glass insert for fresh flowers"]
        ],
        warranty: {
            duration: "6 months",
            coverage: "Print defects, layer separation, cracks present on delivery",
            terms: "Not covered: heat damage (above 55°C), direct sunlight fading, drops or misuse. Claims need the order ID and photos within 7 days of noticing the issue."
        }
    },
    {
        key: 2,
        name: "Geometric Low-Poly Planter with Saucer",
        category: "home-decor",
        material: "PETG",
        materials: ["petg"],
        color: "Pearl White",
        colorOptions: "Grey, Sage Green",
        quantity: 60,
        oldPrice: 999,
        newPrice: 749,
        weightGrams: 240,
        dims: { length: 156, width: 156, height: 125 },
        description: "A faceted low-poly planter with a matching drip saucer. Made in PETG, which is water-resistant and UV-stable, so it works indoors and on shaded balconies. Perfect for succulents and small indoor plants.",
        specs: [
            ["Dimensions", "156 mm (W) x 125 mm (H)"],
            ["Pot capacity", "Approx. 0.9 litre"],
            ["Weight", "240 g"],
            ["Drainage", "1 drainage hole (8 mm)"],
            ["Wall thickness", "2.4 mm"],
            ["Includes", "Planter and saucer (plant not included)"]
        ],
        warranty: {
            duration: "1 year",
            coverage: "Leakage, cracks, manufacturing defects",
            terms: "Replacement only. Not covered: physical damage, frost damage or use with hot water."
        }
    },
    {
        key: 3,
        name: "Adjustable Mobile Phone Stand",
        category: "desk-office-accessories",
        material: "PLA+",
        materials: ["pla"],
        color: "Black with Orange Support",
        colorOptions: "White/Blue",
        quantity: 120,
        oldPrice: 599,
        newPrice: 399,
        weightGrams: 110,
        dims: { length: 105, width: 80, height: 120 },
        description: "A sturdy desk stand for phones and small tablets. The back support can be set at 3 angles for video calls, reading or watching videos. A front lip with a cable slot lets you charge while the phone is docked.",
        specs: [
            ["Dimensions", "80 mm (W) x 105 mm (D) x 120 mm (H)"],
            ["Weight", "110 g"],
            ["Fits", "Phones 4.7\" to 7.9\", tablets up to 8\""],
            ["Angles", "50 / 60 / 70 degrees"],
            ["Base", "Anti-slip rubber feet"],
            ["Charging slot", "14 mm cable opening"]
        ],
        warranty: {
            duration: "1 year",
            coverage: "Breakage of hinge or support under normal use",
            terms: "Free replacement part shipped. Not covered: loads above 1 kg, heat or deliberate damage."
        }
    },
    {
        key: 4,
        name: "Modular Desk Organizer (5 Compartments)",
        category: "desk-office-accessories",
        material: "PLA",
        materials: ["pla"],
        color: "Multicolour (Blue, Yellow, Orange, White)",
        colorOptions: "",
        quantity: 35,
        oldPrice: 1499,
        newPrice: 1099,
        weightGrams: 320,
        dims: { length: 80, width: 130, height: 100 },
        description: "A five-compartment organiser for pens, scissors, sticky notes, cards and cables. Each block can be rearranged to fit your desk layout. Bright Bauhaus-style colours make it a fun addition to any workspace.",
        specs: [
            ["Overall size", "130 mm (W) x 80 mm (D) x 100 mm (H)"],
            ["Compartments", "5 (heights 35 / 50 / 70 / 80 / 100 mm)"],
            ["Weight", "320 g"],
            ["Wall thickness", "3 mm"],
            ["Assembly", "Snap-fit, no tools required"]
        ],
        warranty: {
            duration: "6 months",
            coverage: "Broken snap joints, warping, print defects",
            terms: "A single module is replaced if faulty. Not covered: fading, scratches or heat exposure."
        }
    },
    {
        key: 5,
        name: "Headphone Stand with Wood-Finish Pole",
        category: "desk-office-accessories",
        material: "PETG (base and hanger) + wood-fill PLA (pole)",
        materials: ["petg", "pla"],
        color: "Matte Black / Walnut Brown",
        colorOptions: "",
        quantity: 40,
        oldPrice: 1199,
        newPrice: 849,
        weightGrams: 290,
        dims: { length: 120, width: 164, height: 260 },
        description: "A minimal stand that keeps gaming and studio headphones in shape and off the desk. The curved hanger matches the headband shape, and the weighted base stops tipping.",
        specs: [
            ["Dimensions", "164 mm (W) x 120 mm (D) x 260 mm (H)"],
            ["Weight", "290 g"],
            ["Max load", "800 g"],
            ["Base diameter", "120 mm, weighted"],
            ["Fits", "Over-ear headphones up to 200 mm wide"],
            ["Assembly", "3 parts, screw-in"]
        ],
        warranty: {
            duration: "1 year",
            coverage: "Thread breakage, cracks in hanger or base",
            terms: "Free spare part. Not covered: loads above 800 g or outdoor use."
        }
    },
    {
        key: 6,
        name: "3D Moon Lamp (16 Colour RGB LED)",
        category: "lighting",
        material: "PLA (lunar shade) + wood-fill PLA (stand)",
        materials: ["pla"],
        color: "Warm Ivory (RGB light) with Wooden Stand",
        colorOptions: "",
        quantity: 25,
        oldPrice: 2499,
        newPrice: 1799,
        weightGrams: 350,
        dims: { length: 150, width: 150, height: 180 },
        description: "A realistic moon lamp printed from NASA lunar surface data. Touch-controlled RGB LED with 16 colours and remote control. A relaxing night light and a popular gift.",
        specs: [
            ["Sphere size", "15 cm diameter"],
            ["Weight", "350 g (with stand)"],
            ["Light source", "RGB LED, 16 colours, 4 modes"],
            ["Power", "Rechargeable 1000 mAh, USB Type-C"],
            ["Battery life", "8 to 12 hours"],
            ["In the box", "Lamp, wooden stand, remote, USB cable"]
        ],
        warranty: {
            duration: "1 year (LED and electronics), 6 months (shade)",
            coverage: "LED failure, battery and charging faults, shade cracks on delivery",
            terms: "Repair or replacement. Not covered: water damage, non-original chargers, broken shade from drops."
        }
    },
    {
        key: 7,
        name: "Flexible Cable Management Clips (Pack of 5)",
        category: "organizers-utility",
        material: "TPU (flexible)",
        materials: ["tpu"],
        color: "Mixed (Orange, Blue, Green, Yellow, Black)",
        colorOptions: "",
        quantity: 250,
        oldPrice: 299,
        newPrice: 199,
        weightGrams: null,
        dims: { length: 30, width: 26, height: 14 },
        description: "Flexible clips that keep charging cables and wires in place on desks, bedsides and car dashboards. Soft TPU grips the cable without damage, and the 3M adhesive base sticks firmly to smooth surfaces.",
        specs: [
            ["Clip size", "30 mm (L) x 26 mm (W) x 14 mm (H)"],
            ["Cable fit", "3 to 8 mm diameter"],
            ["Pack contents", "5 clips"],
            ["Mounting", "3M VHB adhesive pad"],
            ["Temperature range", "-20°C to 70°C"]
        ],
        warranty: {
            duration: "3 months",
            coverage: "Adhesive failure, tearing under normal use",
            terms: "A replacement pack is sent once per order. Not covered: rough or dusty surfaces, re-used adhesive pads."
        }
    },
    {
        key: 8,
        name: "Hexagon Pen Holder Set (2 pcs)",
        category: "desk-office-accessories",
        material: "PLA Silk",
        materials: ["pla"],
        color: "Royal Purple + Pearl White",
        colorOptions: "",
        quantity: 80,
        oldPrice: 699,
        newPrice: 499,
        weightGrams: 150,
        dims: { length: 90, width: 90, height: 110 },
        description: "A pair of hexagon pen holders in a glossy silk finish. The large cup holds pens and markers. The small cup is for clips, erasers or brushes. They nest side by side for a clean desk setup.",
        specs: [
            ["Large cup", "90 mm (W) x 110 mm (H)"],
            ["Small cup", "60 mm (W) x 75 mm (H)"],
            ["Weight", "150 g (set)"],
            ["Finish", "Silk glossy"],
            ["Base", "Felt pads to prevent scratches"]
        ],
        warranty: {
            duration: "6 months",
            coverage: "Cracks, layer separation",
            terms: "Replacement only. Not covered: colour change from sunlight or heat."
        }
    },
    {
        key: 9,
        name: "3D Printed Chess Set with Board (32 Pieces)",
        category: "toys-games-hobby",
        material: "PLA+ (pieces), wood-fill PLA (board tiles)",
        materials: ["pla"],
        color: "Ivory White / Jet Black, Brown Board",
        colorOptions: "",
        quantity: 18,
        oldPrice: 3499,
        newPrice: 2699,
        weightGrams: 1600,
        dims: { length: 420, width: 420, height: 120 },
        description: "A complete chess set with weighted pieces and a foldable board made from interlocking tiles. Classic Staunton-inspired design with crisp detail. Great for home play, clubs and gifting.",
        specs: [
            ["King height", "120 mm"],
            ["Pawn height", "64 mm"],
            ["Board size", "420 x 420 mm (52 mm squares)"],
            ["Pieces", "32 (16 white, 16 black), weighted base, felt bottom"],
            ["Total weight", "1.6 kg"],
            ["Packing", "Storage box included"]
        ],
        warranty: {
            duration: "1 year",
            coverage: "Missing or broken pieces on delivery, print defects",
            terms: "Single lost pieces can be bought separately. Not covered: pieces lost or broken by the user."
        }
    },
    {
        key: 10,
        name: "Wall Mounted Key & Coat Hook Rail (3 Hooks)",
        category: "organizers-utility",
        material: "PETG",
        materials: ["petg"],
        color: "White Rail with Teal Hooks",
        colorOptions: "",
        quantity: 70,
        oldPrice: 799,
        newPrice: 549,
        weightGrams: 95,
        dims: { length: 180, width: 48, height: 50 },
        description: "A strong wall rail with three hooks for keys, bags, caps and light jackets. Can be mounted with screws or heavy-duty adhesive tape. Clean, modern look for entrances and bedrooms.",
        specs: [
            ["Dimensions", "180 mm (L) x 48 mm (D) x 50 mm (H)"],
            ["Hooks", "3"],
            ["Load per hook", "3 kg (screw mount), 1 kg (adhesive)"],
            ["Weight", "95 g"],
            ["In the box", "Rail, 2 screws, 2 wall plugs, adhesive strips"]
        ],
        warranty: {
            duration: "1 year",
            coverage: "Hook breakage within rated load",
            terms: "Free replacement. Not covered: overload, wall damage, wrong installation."
        }
    },
    {
        key: 11,
        name: "Hexagon Coaster Set with Holder (5 pcs)",
        category: "home-decor",
        material: "PLA (coasters) + TPU anti-slip bottom",
        materials: ["pla", "tpu"],
        color: "Multicolour (Orange, Blue, Green, Yellow, Purple)",
        colorOptions: "",
        quantity: 55,
        oldPrice: 899,
        newPrice: 649,
        weightGrams: 210,
        dims: { length: 90, width: 90, height: 5 },
        description: "Colourful hexagon coasters that protect tables from mugs and glasses. Each coaster has a soft TPU base so it won't slide. Comes with a matching holder for tidy storage.",
        specs: [
            ["Coaster size", "90 mm (across corners) x 5 mm"],
            ["Set contents", "5 coasters + 1 holder"],
            ["Weight", "210 g (set)"],
            ["Heat limit", "Hot cups up to 60°C (not for pans)"],
            ["Cleaning", "Wipe with a damp cloth, not dishwasher safe"]
        ],
        warranty: {
            duration: "6 months",
            coverage: "Separation of TPU base, print defects",
            terms: "Not covered: warping from very hot items or dishwasher use."
        }
    },
    {
        key: 12,
        name: "Personalised Lithophane Photo Lamp",
        category: "lighting",
        material: "PLA White (photo panel) + PLA Black (base)",
        materials: ["pla"],
        color: "Natural White Panel / Black Base",
        colorOptions: "",
        quantity: 30,
        customizable: true,
        oldPrice: 2199,
        newPrice: 1599,
        weightGrams: null,
        dims: { length: 160, width: 160, height: 120 },
        description: "Upload your favourite photo and we print it as a curved lithophane. When the warm LED is switched on, the photo appears in fine detail. A memorable gift for birthdays, anniversaries and weddings. Made to order.",
        specs: [
            ["Panel size", "140 mm (W) x 120 mm (H), curved"],
            ["Base", "160 mm diameter"],
            ["Light", "Warm white LED, 3000 K"],
            ["Power", "USB powered (5 V), cable included"],
            ["Photo format", "JPG / PNG, minimum 1 MP"],
            ["Production", "Dispatched in 3 to 5 working days"]
        ],
        warranty: {
            duration: "1 year (LED), 6 months (panel)",
            coverage: "LED failure, panel cracks on delivery",
            terms: "Custom product: no returns for change of mind. Free reprint if a photo quality issue is our fault."
        }
    },
    {
        key: 13,
        name: "Custom Name Keychain",
        category: "organizers-utility",
        material: "PLA (dual colour)",
        materials: ["pla"],
        color: "Royal Blue Base / White Letters",
        colorOptions: "Custom colours available",
        quantity: 500,
        customizable: true,
        oldPrice: 249,
        newPrice: 149,
        weightGrams: 12,
        dims: { length: 140, width: 44, height: 7 },
        description: "A personalised keychain with your name or text in raised letters. Lightweight, durable and perfect for bags and keys, or as a party return gift. Bulk orders are welcome.",
        specs: [
            ["Size", "140 mm (L) x 44 mm (W) x 7 mm (H)"],
            ["Text limit", "Up to 10 characters"],
            ["Weight", "12 g"],
            ["Ring", "Stainless steel split ring, 25 mm"],
            ["Bulk pricing", "10% off on 25+ pieces"]
        ],
        warranty: {
            duration: "3 months",
            coverage: "Letter detachment, broken ring hole",
            terms: "Custom product: replaced only for spelling errors made by us or manufacturing defects."
        }
    },
    {
        key: 14,
        name: "Spinning Gear Fidget Desk Toy",
        category: "toys-games-hobby",
        material: "PLA+",
        materials: ["pla"],
        color: "Orange, Yellow, Blue",
        colorOptions: "",
        quantity: 90,
        oldPrice: 549,
        newPrice: 379,
        weightGrams: 75,
        dims: { length: 125, width: 180, height: 20 },
        description: "A satisfying three-gear fidget toy. Turn one gear and all three spin together. Printed in place with no assembly needed. Good for stress relief and as a desk showpiece. Suitable for ages 8+.",
        specs: [
            ["Size", "180 mm (W) x 125 mm (D) x 20 mm (H)"],
            ["Gears", "3 (20T main, 2 x 10T)"],
            ["Weight", "75 g"],
            ["Mechanism", "Print-in-place, centre axle"],
            ["Age", "8+ (contains small parts)"]
        ],
        warranty: {
            duration: "6 months",
            coverage: "Gear jamming or broken teeth from normal use",
            terms: "Not covered: forced spinning, chewing, or use by children under 8."
        }
    },
    {
        key: 15,
        name: "Drone Propeller Guard Set (5-inch FPV)",
        category: "toys-games-hobby",
        material: "Nylon PA12 (carbon fibre filled)",
        materials: [],
        color: "Black Guards / Orange Frame Brace",
        colorOptions: "",
        quantity: 20,
        oldPrice: 1899,
        newPrice: 1449,
        weightGrams: 62,
        dims: { length: 108, width: 108, height: null },
        description: "Lightweight, impact-resistant propeller guards for 5-inch FPV drones. Protect propellers, people and walls during indoor flying and practice sessions. Quick mounting with the included screws.",
        specs: [
            ["Fits", "5-inch props, 220 to 250 mm wheelbase frames"],
            ["Guard diameter", "108 mm (inner 96 mm)"],
            ["Weight", "62 g (set of 4 + brace)"],
            ["Material", "PA12-CF, impact and heat resistant (up to 120°C)"],
            ["In the box", "4 guards, 1 cross brace, M3 screws"]
        ],
        warranty: {
            duration: "3 months",
            coverage: "Manufacturing defects and fitment issues",
            terms: "Crash damage is not covered (wear item). Fitment problems: exchange within 7 days of delivery."
        }
    }
];

module.exports = { categories, products };
