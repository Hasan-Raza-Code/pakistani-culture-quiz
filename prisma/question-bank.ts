export type QuestionCategoryName =
  | "HISTORY"
  | "FOOD"
  | "CULTURE"
  | "PLACES"
  | "LANGUAGES"
  | "FESTIVALS"
  | "SYMBOLS";

export type SeedQuestion = {
  order: number;
  category: QuestionCategoryName;
  questionText: string;
  options: [string, string, string, string];
  correctAnswer: 0 | 1 | 2 | 3;
  explanation: string;
};

export const EXPECTED_DISTRIBUTION: Record<QuestionCategoryName, number> = {
  HISTORY: 4,
  FOOD: 3,
  CULTURE: 4,
  PLACES: 3,
  LANGUAGES: 2,
  FESTIVALS: 2,
  SYMBOLS: 2,
};

export const QUESTIONS: SeedQuestion[] = [
  {
    order: 1,
    category: "HISTORY",
    questionText: "In which year did Pakistan gain independence?",
    options: ["1945", "1946", "1947", "1948"],
    correctAnswer: 2,
    explanation: "Pakistan became independent on 14 August 1947.",
  },
  {
    order: 2,
    category: "HISTORY",
    questionText: "Who is regarded as the founder of Pakistan?",
    options: [
      "Muhammad Ali Jinnah",
      "Allama Iqbal",
      "Liaquat Ali Khan",
      "Sir Syed Ahmad Khan",
    ],
    correctAnswer: 0,
    explanation:
      "Muhammad Ali Jinnah led the movement for a separate homeland and became Pakistan's first Governor-General.",
  },
  {
    order: 3,
    category: "HISTORY",
    questionText: "The Lahore Resolution was passed in which year?",
    options: ["1930", "1940", "1947", "1956"],
    correctAnswer: 1,
    explanation:
      "The resolution demanding independent states for Muslim-majority regions was passed at Lahore on 23 March 1940.",
  },
  {
    order: 4,
    category: "HISTORY",
    questionText: "Which city served as Pakistan's first capital?",
    options: ["Karachi", "Lahore", "Islamabad", "Peshawar"],
    correctAnswer: 0,
    explanation:
      "Karachi was the capital from 1947 until the capital moved north in the late 1950s.",
  },
  {
    order: 5,
    category: "FOOD",
    questionText: '"Sarson ka saag" is mainly made from which leafy vegetable?',
    options: ["Mustard greens", "Spinach", "Fenugreek", "Coriander"],
    correctAnswer: 0,
    explanation:
      "Sarson ka saag is a Punjabi dish built around mustard greens, often eaten with makki di roti.",
  },
  {
    order: 6,
    category: "FOOD",
    questionText: "Which city is especially famous for chapli kebab?",
    options: ["Peshawar", "Karachi", "Multan", "Quetta"],
    correctAnswer: 0,
    explanation:
      "Chapli kebab is a flat, spiced minced-meat kebab strongly associated with Peshawar.",
  },
  {
    order: 7,
    category: "FOOD",
    questionText: '"Garam masala" is best described as what?',
    options: [
      "A blend of ground spices",
      "A type of rice",
      "A sweet dessert",
      "A fermented drink",
    ],
    correctAnswer: 0,
    explanation:
      "Garam masala is a warming spice blend used across Pakistani cooking.",
  },
  {
    order: 8,
    category: "CULTURE",
    questionText:
      "What is the traditional dress worn by both men and women in Pakistan?",
    options: ["Shalwar kameez", "Sari", "Lungi", "Sherwani"],
    correctAnswer: 0,
    explanation:
      "The shalwar kameez is the everyday traditional outfit across the country.",
  },
  {
    order: 9,
    category: "CULTURE",
    questionText: "Which folk dance is traditionally associated with Punjab?",
    options: ["Bhangra", "Attan", "Khattak", "Ho Jamalo"],
    correctAnswer: 0,
    explanation:
      "Bhangra is an energetic Punjabi folk dance tied to harvest celebrations.",
  },
  {
    order: 10,
    category: "CULTURE",
    questionText:
      "Truck art is a popular form of decoration applied mainly to what?",
    options: ["Trucks and buses", "Mosque domes", "Carpets", "Jewellery"],
    correctAnswer: 0,
    explanation:
      "Pakistani truck art covers vehicles with bright patterns, poetry and motifs.",
  },
  {
    order: 11,
    category: "CULTURE",
    questionText: 'The tradition of "mehndi" involves what?',
    options: [
      "Applying henna designs",
      "Flying kites",
      "Cooking rice",
      "Wrestling",
    ],
    correctAnswer: 0,
    explanation:
      "Mehndi is henna decoration applied to hands, especially at weddings and Eid.",
  },
  {
    order: 12,
    category: "PLACES",
    questionText: "The Badshahi Mosque is located in which city?",
    options: ["Lahore", "Karachi", "Peshawar", "Islamabad"],
    correctAnswer: 0,
    explanation:
      "The Badshahi Mosque, built under Emperor Aurangzeb, stands in Lahore.",
  },
  {
    order: 13,
    category: "PLACES",
    questionText:
      "Mohenjo-daro is an ancient archaeological site in which province?",
    options: ["Sindh", "Punjab", "Balochistan", "Khyber Pakhtunkhwa"],
    correctAnswer: 0,
    explanation:
      "Mohenjo-daro, a major Indus Valley Civilisation city, is in Sindh.",
  },
  {
    order: 14,
    category: "PLACES",
    questionText:
      "K2, the world's second-highest mountain, lies in which range?",
    options: ["Karakoram", "Himalayas", "Hindu Kush", "Sulaiman"],
    correctAnswer: 0,
    explanation:
      "K2 (8,611 m) is part of the Karakoram range in Gilgit-Baltistan.",
  },
  {
    order: 15,
    category: "LANGUAGES",
    questionText: "What is the national language of Pakistan?",
    options: ["Urdu", "Punjabi", "Sindhi", "Pashto"],
    correctAnswer: 0,
    explanation:
      "Urdu is the national language; many regional languages are also spoken.",
  },
  {
    order: 16,
    category: "LANGUAGES",
    questionText:
      "Who is widely regarded as the national poet of Pakistan?",
    options: [
      "Allama Muhammad Iqbal",
      "Faiz Ahmed Faiz",
      "Mirza Ghalib",
      "Ahmed Faraz",
    ],
    correctAnswer: 0,
    explanation:
      "Allama Iqbal's poetry inspired the idea of a separate Muslim homeland.",
  },
  {
    order: 17,
    category: "FESTIVALS",
    questionText:
      "The Shandur Polo Festival takes place at Shandur Pass, linking Chitral with which region?",
    options: ["Gilgit", "Hunza", "Swat", "Skardu"],
    correctAnswer: 0,
    explanation:
      "Shandur Top connects Chitral with Ghizer district in Gilgit-Baltistan and hosts the famous polo festival.",
  },
  {
    order: 18,
    category: "FESTIVALS",
    questionText:
      "Basant, the spring kite festival, is most associated with which city?",
    options: ["Lahore", "Peshawar", "Quetta", "Karachi"],
    correctAnswer: 0,
    explanation: "Lahore is historically the centre of Basant kite flying.",
  },
  {
    order: 19,
    category: "SYMBOLS",
    questionText: "What is the national animal of Pakistan?",
    options: ["Markhor", "Snow leopard", "Chukar", "Ibex"],
    correctAnswer: 0,
    explanation:
      "The markhor, a wild mountain goat, is Pakistan's national animal.",
  },
  {
    order: 20,
    category: "SYMBOLS",
    questionText: "What is the national tree of Pakistan?",
    options: ["Deodar", "Neem", "Banyan", "Date palm"],
    correctAnswer: 0,
    explanation:
      "The deodar cedar (Cedrus deodara) is the national tree.",
  },
];

export function validateSeedContent(questions: SeedQuestion[] = QUESTIONS): void {
  if (questions.length !== 20) {
    throw new Error(
      `Seed must contain exactly 20 questions, found ${questions.length}.`,
    );
  }

  const orders = new Set(questions.map((question) => question.order));
  if (orders.size !== 20) {
    throw new Error("Seed contains duplicate question order values.");
  }

  const texts = new Set(questions.map((question) => question.questionText));
  if (texts.size !== 20) {
    throw new Error("Seed contains duplicate question text.");
  }

  const distribution = new Map<QuestionCategoryName, number>();

  for (const question of questions) {
    if (question.options.length !== 4) {
      throw new Error(`Question ${question.order} must have four options.`);
    }
    if (new Set(question.options).size !== 4) {
      throw new Error(`Question ${question.order} has duplicate options.`);
    }
    if (question.options.some((option) => option.trim().length === 0)) {
      throw new Error(`Question ${question.order} has an empty option.`);
    }
    if (
      !Number.isInteger(question.correctAnswer) ||
      question.correctAnswer < 0 ||
      question.correctAnswer > 3
    ) {
      throw new Error(
        `Question ${question.order} has an invalid correct answer index.`,
      );
    }
    if (question.explanation.trim().length === 0) {
      throw new Error(`Question ${question.order} is missing an explanation.`);
    }
    distribution.set(
      question.category,
      (distribution.get(question.category) ?? 0) + 1,
    );
  }

  for (const [category, expected] of Object.entries(EXPECTED_DISTRIBUTION)) {
    const actual = distribution.get(category as QuestionCategoryName) ?? 0;
    if (actual !== expected) {
      throw new Error(
        `Category ${category} should have ${expected} questions, found ${actual}.`,
      );
    }
  }
}
