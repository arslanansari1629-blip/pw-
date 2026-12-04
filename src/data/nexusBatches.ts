// ---------------------------------------------------------------------------
// Real batch catalog scraped from https://nexuslearnings.ai.studio/pw/ (its
// publicly server-rendered "All Batches" listing). This is FACTUAL listing
// metadata only: course titles, ids, exam, language, price, dates, banner URLs.
//
// It does NOT include any copyrighted lecture/video/note content. The batch
// detail, subject and lecture pages are generated as SAMPLE content in
// `catalog.ts` (getBatch) so the UI is functional without redistributing PW's
// paid material. Point getBatch() at your own rights-cleared data to replace it.
// ---------------------------------------------------------------------------

export interface NexusBatch {
  id: string; // real batch_id from the source site
  title: string;
  exam: string; // JEE | NEET | Academic & Competitive
  language: string;
  status: string; // Ongoing
  startedOn: string; // "13 Apr 2026"
  price: string; // "Free"
  mrp: string; // original price, e.g. "₹3359"
  discount: string; // "100% OFF"
  image: string; // banner image URL
}

export const nexusBatches: NexusBatch[] = [
  {
    id: "698ad3519549b300a5e1cc6a",
    title: "Arjuna JEE 2027",
    exam: "JEE",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "13 Apr 2026",
    price: "Free",
    mrp: "₹3359",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/bb464a1b-1525-48df-8c4e-a7e607038bf7.jpeg",
  },
  {
    id: "6779345c20fa0756e4a7fd08",
    title: "Lakshya JEE 2027",
    exam: "JEE",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "26 Mar 2026",
    price: "Free",
    mrp: "₹2099",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/840830ff-b6f8-41c0-b969-f7f31bad92db.jpeg",
  },
  {
    id: "698ad35209494b495cfcc9c4",
    title: "Prayas 2027",
    exam: "Academic & Competitive",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "22 Apr 2026",
    price: "Free",
    mrp: "₹2099",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/6a95f5ca-dd0c-47a2-b208-02c695c0f037.png",
  },
  {
    id: "697cddabf050baa08837223e",
    title: "PARISHRAM 2027 (Class 12th)",
    exam: "Academic & Competitive",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "23 Apr 2026",
    price: "Free",
    mrp: "₹3080",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/503428a1-41c2-4251-88b3-aa816ec9cffc.png",
  },
  {
    id: "69897f0a4c12aeb013d4ea52",
    title: "Yakeen 2027",
    exam: "Academic & Competitive",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "15 Apr 2026",
    price: "Free",
    mrp: "₹4899",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/ae0f6c39-5c61-443e-8645-862da0d70c41.png",
  },
  {
    id: "6ad06016c385d2692cc98989",
    title: "Caiib Fastrack + MCQ Batch Dec 2026 with Test Series",
    exam: "Academic & Competitive",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "28 Oct 2027",
    price: "Free",
    mrp: "₹3919",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/8df420d4-26ed-45b7-86d4-82c2b547779c.png",
  },
  {
    id: "68bfffbee313bed3a8b9ace2",
    title: "Super 1500 GATE 2028 Batch - (Hinglish) - Civil",
    exam: "Academic & Competitive",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "27 Sep 2027",
    price: "Free",
    mrp: "₹2100",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/bb464a1b-1525-48df-8c4e-a7e607038bf7.jpeg",
  },
  {
    id: "6aec60ded15c522d06b54294",
    title: "Uday Maharashtra (Class 11th) 2028",
    exam: "Academic & Competitive",
    language: "Bilingual",
    status: "Ongoing",
    startedOn: "19 Jul 2027",
    price: "Free",
    mrp: "₹5180",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/e48dc546-9465-41f3-b0b2-99617f6cd67e.png",
  },
  {
    id: "6aec6630c85bbe1d22845704",
    title: "NEEV 2028 (Class 9th) Maharashtra",
    exam: "Academic & Competitive",
    language: "Bilingual",
    status: "Ongoing",
    startedOn: "27 Jun 2027",
    price: "Free",
    mrp: "₹4480",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/6cce7056-e3c5-4681-9447-14f068d3f4ba.png",
  },
  {
    id: "6ae08ddac5c318ccf9d4cff2",
    title: "Pragati 2 PUC 2028",
    exam: "Academic & Competitive",
    language: "Kannada",
    status: "Ongoing",
    startedOn: "15 Jun 2027",
    price: "Free",
    mrp: "₹4899",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/dbd1dca6-01dd-4dc4-b8f2-de6d6e7f3442.png",
  },
  {
    id: "6aca0b5618a51d79e757e94f",
    title: "Select 360 - Mains Test Series 2027 (हिंदी)",
    exam: "Academic & Competitive",
    language: "Hindi",
    status: "Ongoing",
    startedOn: "14 Jun 2027",
    price: "Free",
    mrp: "₹350",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/4b33881b-8568-4cd2-b5fb-2b8ec7fa29ee.png",
  },
  {
    id: "6ae093f37b4fd9488a1d7e51",
    title: "Yakeen NEET Kannada 2028",
    exam: "NEET",
    language: "Kannada",
    status: "Ongoing",
    startedOn: "08 Jun 2027",
    price: "Free",
    mrp: "₹5599",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/22f65496-15eb-4ba8-8323-3278a6d13bf0.png",
  },
  {
    id: "6ad1f45141e7cf0749ae68f5",
    title: "Parishram Maharashtra HSC 2028",
    exam: "Academic & Competitive",
    language: "Bilingual",
    status: "Ongoing",
    startedOn: "18 May 2027",
    price: "Free",
    mrp: "₹5320",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/de04a34e-9fe2-4ab5-8c0d-87881350dd85.png",
  },
  {
    id: "6ae0a2a961306a7635da8950",
    title: "Arjuna KCET 2028",
    exam: "Academic & Competitive",
    language: "Kannada",
    status: "Ongoing",
    startedOn: "11 May 2027",
    price: "Free",
    mrp: "₹4899",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/5d0d7746-d13e-4a4a-aa14-f3e44d4b0c98.png",
  },
  {
    id: "6ae0ad7db2129ee42f36153f",
    title: "Khadgam AP 10th Class 2028",
    exam: "Academic & Competitive",
    language: "Telugu",
    status: "Ongoing",
    startedOn: "10 May 2027",
    price: "Free",
    mrp: "₹2799",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/c4471e97-2c41-4ba9-a3ab-becf44d3b699.png",
  },
  {
    id: "6ae0aa9c1d682c0977acd5ff",
    title: "Khadgam TG 10th Class 2028",
    exam: "Academic & Competitive",
    language: "Telugu",
    status: "Ongoing",
    startedOn: "10 May 2027",
    price: "Free",
    mrp: "₹2799",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/2fd6a9f1-6b02-455c-84b6-e9887e0cb5d1.png",
  },
  {
    id: "6acf358e070222b2b3b66b8a",
    title: "UDAY Power Batch Target 2029 1.2 (FSA12AB27)",
    exam: "Academic & Competitive",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "03 May 2027",
    price: "Free",
    mrp: "₹7000",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/69e6176b-8080-40d6-b231-de35e8675184.jpg",
  },
  {
    id: "6ace093c7f34f9fab31cf0cd",
    title: "UDAY Power Batch Target 2028 1.1 (FSA11AB27)",
    exam: "Academic & Competitive",
    language: "Hinglish",
    status: "Ongoing",
    startedOn: "03 May 2027",
    price: "Free",
    mrp: "₹7000",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/db61de9a-0770-444b-a9e1-952410110f00.jpg",
  },
  {
    id: "6ad31fce7d9f2b9f4bc34ee6",
    title: "Udaan Gujarati 2028",
    exam: "Academic & Competitive",
    language: "Gujrati",
    status: "Ongoing",
    startedOn: "27 Apr 2027",
    price: "Free",
    mrp: "₹4620",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/fc8c5052-6fa2-4ff3-901a-a35cfa018dca.png",
  },
  {
    id: "6ad1ee7964c37506fc6196b7",
    title: "Udaan 2028 (Class 10th) Maharashtra",
    exam: "Academic & Competitive",
    language: "Bilingual",
    status: "Ongoing",
    startedOn: "26 Apr 2027",
    price: "Free",
    mrp: "₹5600",
    discount: "100% OFF",
    image:
      "https://static.pw.live/5eb393ee95fab7468a79d189/ADMIN/4bda495f-4da0-465c-9bcf-487860ec2e42.png",
  },
];
