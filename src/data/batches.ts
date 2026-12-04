// Sample data for the EduVibe clone.
// NOTE: All batches, subjects, and lectures below are PLACEHOLDER / SAMPLE
// content for the UI. Replace with content you have the rights to distribute.

export type LectureType = "video" | "notes" | "dpp";

export interface Lecture {
  id: string;
  title: string;
  duration: string;
  type: LectureType;
  done?: boolean;
}

export interface Chapter {
  id: string;
  name: string;
  lectures: Lecture[];
}

export interface Subject {
  id: string;
  name: string;
  icon: string;
  chapters: Chapter[];
}

export interface Batch {
  id: string;
  title: string;
  tag: string;
  exam: "JEE" | "NEET" | "Foundation" | "Board" | "SSC" | "CUET";
  subtitle: string;
  description: string;
  students: string;
  rating: number;
  gradient: string; // css gradient for the media banner
  subjects: Subject[];
}

const V = (id: string, title: string, duration: string, done = false): Lecture => ({
  id,
  title,
  duration,
  type: "video",
  done,
});
const N = (id: string, title: string): Lecture => ({
  id,
  title,
  duration: "PDF",
  type: "notes",
});
const D = (id: string, title: string): Lecture => ({
  id,
  title,
  duration: "20 Qs",
  type: "dpp",
});

export const batches: Batch[] = [
  {
    id: "lakshya-jee-2026",
    title: "Lakshya JEE 2026",
    tag: "Class 12",
    exam: "JEE",
    subtitle: "Complete JEE Main + Advanced preparation for Class 12",
    description:
      "A full-year roadmap covering Physics, Chemistry and Mathematics with live lectures, DPPs, and test series — built for selection in JEE 2026.",
    students: "480K",
    rating: 4.9,
    gradient: "linear-gradient(135deg,#ffd02f,#f5b800 60%,#ff8a3d)",
    subjects: [
      {
        id: "phy",
        name: "Physics",
        icon: "⚛️",
        chapters: [
          {
            id: "c1",
            name: "Electrostatics",
            lectures: [
              V("l1", "Coulomb's Law & Electric Field", "52:14", true),
              V("l2", "Gauss Theorem", "48:09", true),
              N("n1", "Electrostatics — Class Notes"),
              D("d1", "Electrostatics — DPP 01"),
              V("l3", "Capacitance", "56:41"),
            ],
          },
          {
            id: "c2",
            name: "Current Electricity",
            lectures: [
              V("l4", "Ohm's Law & Resistance", "44:20"),
              V("l5", "Kirchhoff's Rules", "50:33"),
              N("n2", "Current Electricity — Class Notes"),
            ],
          },
        ],
      },
      {
        id: "chem",
        name: "Chemistry",
        icon: "🧪",
        chapters: [
          {
            id: "c3",
            name: "Mole Concept",
            lectures: [
              V("l6", "Atomic & Molecular Mass", "39:55", true),
              V("l7", "Stoichiometry", "47:12"),
              D("d2", "Mole Concept — DPP 01"),
            ],
          },
        ],
      },
      {
        id: "math",
        name: "Mathematics",
        icon: "📐",
        chapters: [
          {
            id: "c4",
            name: "Calculus — Limits",
            lectures: [
              V("l8", "Concept of Limits", "41:08", true),
              V("l9", "L'Hospital Rule", "38:47"),
              N("n3", "Limits — Class Notes"),
              D("d3", "Limits — DPP 01"),
            ],
          },
        ],
      },
    ],
  },
  {
    id: "yakeen-neet-2026",
    title: "Yakeen NEET 2026",
    tag: "Dropper",
    exam: "NEET",
    subtitle: "NEET UG focused batch for repeaters",
    description:
      "Biology, Physics and Chemistry tailored for NEET 2026 with NCERT-first teaching, regular tests, and revision series.",
    students: "620K",
    rating: 4.9,
    gradient: "linear-gradient(135deg,#21c267,#0fa558 60%,#1bd1b0)",
    subjects: [
      {
        id: "bio",
        name: "Biology",
        icon: "🧬",
        chapters: [
          {
            id: "c5",
            name: "Diversity of Living World",
            lectures: [
              V("l10", "Classification of Organisms", "45:30", true),
              N("n4", "Diversity — Class Notes"),
              D("d4", "Diversity — DPP 01"),
            ],
          },
        ],
      },
      {
        id: "phy2",
        name: "Physics",
        icon: "⚛️",
        chapters: [
          {
            id: "c6",
            name: "Motion in a Plane",
            lectures: [
              V("l11", "Vectors & Projectile", "49:18"),
              V("l12", "Relative Motion", "42:55"),
            ],
          },
        ],
      },
    ],
  },
  {
    id: "arjuna-jee-2025",
    title: "Arjuna JEE 2025",
    tag: "Class 11",
    exam: "JEE",
    subtitle: "Foundation batch for Class 11 JEE aspirants",
    description:
      "Start your JEE journey in Class 11 with concept-first teaching, daily practice problems, and mentorship.",
    students: "390K",
    rating: 4.8,
    gradient: "linear-gradient(135deg,#7c5cff,#5b3df0 60%,#a06bff)",
    subjects: [
      {
        id: "math2",
        name: "Mathematics",
        icon: "📐",
        chapters: [
          {
            id: "c7",
            name: "Sets & Relations",
            lectures: [
              V("l13", "Sets & Operations", "36:22", true),
              V("l14", "Types of Relations", "40:11"),
            ],
          },
        ],
      },
    ],
  },
  {
    id: "prayas-jee-2026",
    title: "Prayas JEE 2026",
    tag: "Dropper",
    exam: "JEE",
    subtitle: "One-year intensive batch for JEE droppers",
    description:
      "Complete syllabus revision, advanced problem solving, and full-length test series for JEE 2026 droppers.",
    students: "210K",
    rating: 4.9,
    gradient: "linear-gradient(135deg,#ff6a3d,#ff3d6e 60%,#ff9a3d)",
    subjects: [
      {
        id: "chem2",
        name: "Chemistry",
        icon: "🧪",
        chapters: [
          {
            id: "c8",
            name: "Coordination Compounds",
            lectures: [
              V("l15", "Werner Theory", "47:02"),
              N("n5", "Coordination — Class Notes"),
            ],
          },
        ],
      },
    ],
  },
  {
    id: "foundation-9",
    title: "Foundation Class 9",
    tag: "Class 9",
    exam: "Foundation",
    subtitle: "Build strong basics for Olympiads & future exams",
    description:
      "Concept building for Science and Mathematics with fun projects, quizzes, and Olympiad preparation.",
    students: "150K",
    rating: 4.7,
    gradient: "linear-gradient(135deg,#3dc6ff,#3d7bff 60%,#6b9bff)",
    subjects: [
      {
        id: "sci",
        name: "Science",
        icon: "🔬",
        chapters: [
          {
            id: "c9",
            name: "Matter in Our Surroundings",
            lectures: [V("l16", "States of Matter", "33:40", true)],
          },
        ],
      },
    ],
  },
  {
    id: "board-12",
    title: "Board Crash Course 12",
    tag: "Board",
    exam: "Board",
    subtitle: "CBSE Class 12 board exam crash course",
    description:
      "Last-moment revision, important questions, and previous-year papers for CBSE Class 12 boards.",
    students: "95K",
    rating: 4.8,
    gradient: "linear-gradient(135deg,#ffd02f,#ff7a3d 60%,#ff5d8a)",
    subjects: [
      {
        id: "eng",
        name: "English",
        icon: "📚",
        chapters: [
          {
            id: "c10",
            name: "Flamingo — Prose",
            lectures: [V("l17", "The Last Lesson", "29:18")],
          },
        ],
      },
    ],
  },
];

export function getBatch(id: string): Batch | undefined {
  return batches.find((b) => b.id === id);
}
