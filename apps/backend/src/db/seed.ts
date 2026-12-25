import "dotenv/config";
import { db } from "./index.js";
import { categories, gradeLevels, terms } from "./schema.js";
import { logger } from "../lib/logger.js";

const subjectData = [
  // Languages
  { nameEn: "Arabic", nameAr: "اللغة العربية", slug: "arabic" },
  { nameEn: "English", nameAr: "اللغة الإنجليزية", slug: "english" },
  { nameEn: "French", nameAr: "اللغة الفرنسية", slug: "french" },
  { nameEn: "German", nameAr: "اللغة الألمانية", slug: "german" },
  { nameEn: "Italian", nameAr: "اللغة الإيطالية", slug: "italian" },
  { nameEn: "Spanish", nameAr: "اللغة الإسبانية", slug: "spanish" },

  // Mathematics
  { nameEn: "Mathematics", nameAr: "الرياضيات", slug: "mathematics" },
  { nameEn: "Statistics", nameAr: "الإحصاء", slug: "statistics" },

  // Sciences
  { nameEn: "Science", nameAr: "العلوم", slug: "science" },
  {
    nameEn: "Integrated Science",
    nameAr: "العلوم المتكاملة",
    slug: "integrated-science",
  },
  { nameEn: "Physics", nameAr: "الفيزياء", slug: "physics" },
  { nameEn: "Chemistry", nameAr: "الكيمياء", slug: "chemistry" },
  { nameEn: "Biology", nameAr: "الأحياء", slug: "biology" },
  { nameEn: "Geology", nameAr: "الجيولوجيا", slug: "geology" },

  // Social Studies and Humanities
  {
    nameEn: "Social Studies",
    nameAr: "الدراسات الاجتماعية",
    slug: "social-studies",
  },
  { nameEn: "History", nameAr: "التاريخ", slug: "history" },
  { nameEn: "Geography", nameAr: "الجغرافيا", slug: "geography" },
  { nameEn: "Philosophy", nameAr: "الفلسفة", slug: "philosophy" },
  { nameEn: "Logic", nameAr: "المنطق", slug: "logic" },
  { nameEn: "Psychology", nameAr: "علم النفس", slug: "psychology" },
  { nameEn: "Sociology", nameAr: "علم الاجتماع", slug: "sociology" },

  // Business and Economics
  { nameEn: "Economics", nameAr: "الاقتصاد", slug: "economics" },
  { nameEn: "Accounting", nameAr: "المحاسبة", slug: "accounting" },
  {
    nameEn: "Business Administration",
    nameAr: "إدارة الأعمال",
    slug: "business-administration",
  },
  {
    nameEn: "Financial Literacy",
    nameAr: "الثقافة المالية",
    slug: "financial-literacy",
  },

  // Technology
  { nameEn: "ICT", nameAr: "تكنولوجيا المعلومات والاتصالات", slug: "ict" },
  {
    nameEn: "Computer Studies",
    nameAr: "الحاسب الآلي",
    slug: "computer-studies",
  },
  {
    nameEn: "Programming and AI",
    nameAr: "البرمجة والذكاء الاصطناعي",
    slug: "programming-ai",
  },

  // Religious Education
  {
    nameEn: "Islamic Education",
    nameAr: "التربية الإسلامية",
    slug: "islamic-education",
  },
  {
    nameEn: "Christian Education",
    nameAr: "التربية المسيحية",
    slug: "christian-education",
  },
  {
    nameEn: "Religious Education",
    nameAr: "التربية الدينية",
    slug: "religious-education",
  },

  // Primary-specific subjects
  { nameEn: "Discover", nameAr: "اكتشف", slug: "discover" },
  {
    nameEn: "Multidisciplinary Studies",
    nameAr: "متعدد التخصصات",
    slug: "multidisciplinary-studies",
  },
  {
    nameEn: "Values and Respect for Others",
    nameAr: "القيم واحترام الآخر",
    slug: "values-respect-others",
  },
  { nameEn: "Tokkatsu", nameAr: "أنشطة التوكاتسو", slug: "tokkatsu" },
  { nameEn: "Connect Plus", nameAr: "كونكت بلس", slug: "connect-plus" },

  // Arts and Activities
  { nameEn: "Art Education", nameAr: "التربية الفنية", slug: "art-education" },
  {
    nameEn: "Music Education",
    nameAr: "التربية الموسيقية",
    slug: "music-education",
  },
  {
    nameEn: "Physical Education",
    nameAr: "التربية الرياضية",
    slug: "physical-education",
  },
  {
    nameEn: "Health Education",
    nameAr: "التربية الصحية",
    slug: "health-education",
  },
  {
    nameEn: "Physical and Health Education",
    nameAr: "التربية البدنية والصحية",
    slug: "physical-health-education",
  },
  {
    nameEn: "National Education",
    nameAr: "التربية الوطنية",
    slug: "national-education",
  },
  { nameEn: "Calligraphy", nameAr: "الخط العربي", slug: "calligraphy" },
  { nameEn: "Art and Design", nameAr: "الفنون والتصميم", slug: "art-design" },
];

// School year 2026/2027. `startsAt`/`endsAt` are strings (timestamp mode: "string").
const schoolYear = {
  startsAt: "2026-09-01T00:00:00Z",
  endsAt: "2027-07-01T00:00:00Z",
};

const gradeLevelData = [
  { nameEn: "Grade 1", nameAr: "الصف الأول الابتدائي", slug: "grade-1" },
  { nameEn: "Grade 2", nameAr: "الصف الثاني الابتدائي", slug: "grade-2" },
  { nameEn: "Grade 3", nameAr: "الصف الثالث الابتدائي", slug: "grade-3" },
  { nameEn: "Grade 4", nameAr: "الصف الرابع الابتدائي", slug: "grade-4" },
  { nameEn: "Grade 5", nameAr: "الصف الخامس الابتدائي", slug: "grade-5" },
  { nameEn: "Grade 6", nameAr: "الصف السادس الابتدائي", slug: "grade-6" },
  { nameEn: "Grade 7", nameAr: "الصف الأول الإعدادي", slug: "grade-7" },
  { nameEn: "Grade 8", nameAr: "الصف الثاني الإعدادي", slug: "grade-8" },
  { nameEn: "Grade 9", nameAr: "الصف الثالث الإعدادي", slug: "grade-9" },
  { nameEn: "Grade 10", nameAr: "الصف الأول الثانوي", slug: "grade-10" },
  { nameEn: "Grade 11", nameAr: "الصف الثاني الثانوي", slug: "grade-11" },
  { nameEn: "Grade 12", nameAr: "الصف الثالث الثانوي", slug: "grade-12" },
].map((grade, index) => ({ ...grade, order: index + 1, ...schoolYear }));

// Fixed dev fixtures: the first term is active in October 2026; the second is future.
const termData = [
  {
    nameEn: "First Term 2026/2027",
    nameAr: "الفصل الدراسي الأول 2026/2027",
    slug: "term-1-2026-2027",
    order: 1,
    startsAt: new Date("2026-09-01T00:00:00Z"),
    endsAt: new Date("2027-02-01T00:00:00Z"),
  },
  {
    nameEn: "Second Term 2026/2027",
    nameAr: "الفصل الدراسي الثاني 2026/2027",
    slug: "term-2-2026-2027",
    order: 2,
    startsAt: new Date("2027-02-01T00:00:00Z"),
    endsAt: new Date("2027-07-01T00:00:00Z"),
  },
];

async function seed() {
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(categories)
        .values(subjectData)
        .onConflictDoNothing({ target: categories.slug });

      await tx
        .insert(terms)
        .values(termData)
        .onConflictDoNothing({ target: terms.slug });

      await tx
        .insert(gradeLevels)
        .values(gradeLevelData)
        .onConflictDoNothing({ target: gradeLevels.slug });
    });

    logger.info("Subjects and terms seeded successfully.");
  } finally {
    await db.$client.end();
  }
}

seed().catch((error) => {
  logger.error(error, "Failed to seed the database.");
  process.exitCode = 1;
});
