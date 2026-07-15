import { prisma } from '../lib/prisma.js';
import logger from '../utils/logger.js';

async function seedGenders() {
  logger.info('📝 Seeding genders...');

  const genders = [
    { name: 'Male', displayOrder: 1 },
    { name: 'Female', displayOrder: 2 },
    { name: 'Non-Binary', displayOrder: 3 },
    { name: 'Prefer not to say', displayOrder: 4 },
  ];

  for (const gender of genders) {
    await prisma.gender.upsert({
      where: { name: gender.name },
      update: {},
      create: gender,
    });
  }

  logger.info('✅ Genders seeded');
}

async function seedInterestCategories() {
  logger.info('📝 Seeding interest categories...');

  const categories = [
    { name: 'Sports', icon: '⚽' },
    { name: 'Music', icon: '🎵' },
    { name: 'Art', icon: '🎨' },
    { name: 'Travel', icon: '✈️' },
    { name: 'Food', icon: '🍽️' },
    { name: 'Technology', icon: '💻' },
    { name: 'Books', icon: '📚' },
    { name: 'Movies', icon: '🎬' },
    { name: 'Gaming', icon: '🎮' },
    { name: 'Fitness', icon: '💪' },
  ];

  for (const category of categories) {
    await prisma.interestCategory.upsert({
      where: { name: category.name },
      update: {},
      create: category,
    });
  }

  logger.info('✅ Interest categories seeded');
}

async function seedInterests() {
  logger.info('📝 Seeding interests...');

  const interestsData: Record<string, string[]> = {
    Sports: [
      'Basketball',
      'Soccer',
      'Tennis',
      'Swimming',
      'Hiking',
      'Cycling',
      'Running',
    ],
    Music: ['Pop', 'Rock', 'Hip-Hop', 'Jazz', 'Classical', 'Electronic'],
    Art: ['Painting', 'Sculpture', 'Photography', 'Digital Art'],
    Travel: ['Beach', 'Mountains', 'Cities', 'Adventure', 'Backpacking'],
    Food: ['Cooking', 'Fine Dining', 'Street Food', 'Vegetarian', 'Baking'],
    Technology: ['AI', 'Coding', 'Startups', 'Gadgets', 'Gaming'],
    Books: ['Fiction', 'Non-Fiction', 'Mystery', 'Romance', 'Sci-Fi'],
    Movies: ['Action', 'Comedy', 'Drama', 'Thriller', 'Animation'],
    Gaming: ['FPS', 'RPG', 'Strategy', 'Sports', 'Casual'],
    Fitness: ['Yoga', 'Weight Training', 'Cardio', 'Pilates'],
  };

  for (const [categoryName, interests] of Object.entries(interestsData)) {
    const category = await prisma.interestCategory.findUnique({
      where: { name: categoryName },
    });

    if (!category) continue;

    for (let i = 0; i < interests.length; i++) {
      await prisma.interest.upsert({
        where: {
          categoryId_name: {
            categoryId: category.id,
            name: interests[i],
          },
        },
        update: {},
        create: {
          categoryId: category.id,
          name: interests[i],
          displayOrder: i,
        },
      });
    }
  }

  logger.info('✅ Interests seeded');
}

async function seedPersonalityTraits() {
  logger.info('📝 Seeding personality traits...');

  const traits = [
    { name: 'Introvert / Extrovert', leftLabel: 'Introvert', rightLabel: 'Extrovert' },
    { name: 'Logical / Emotional', leftLabel: 'Logical', rightLabel: 'Emotional' },
    { name: 'Planner / Spontaneous', leftLabel: 'Planner', rightLabel: 'Spontaneous' },
    { name: 'Calm / Energetic', leftLabel: 'Calm', rightLabel: 'Energetic' },
    { name: 'Reserved / Expressive', leftLabel: 'Reserved', rightLabel: 'Expressive' },
    { name: 'Practical / Dreamer', leftLabel: 'Practical', rightLabel: 'Dreamer' },
  ];

  for (let i = 0; i < traits.length; i++) {
    await prisma.personalityTrait.upsert({
      where: { name: traits[i].name },
      update: {},
      create: {
        ...traits[i],
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Personality traits seeded');
}

async function seedCommunicationStyles() {
  logger.info('📝 Seeding communication styles...');

  const styles = [
    { name: 'Direct', description: 'Clear and straightforward communication' },
    { name: 'Diplomatic', description: 'Thoughtful and tactful communication' },
    { name: 'Expressive', description: 'Emotional and enthusiastic communication' },
    { name: 'Reserved', description: 'Quiet and thoughtful communication' },
  ];

  for (let i = 0; i < styles.length; i++) {
    await prisma.communicationStyle.upsert({
      where: { name: styles[i].name },
      update: {},
      create: {
        ...styles[i],
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Communication styles seeded');
}

async function seedValues() {
  logger.info('📝 Seeding values...');

  const values = [
    'Honesty',
    'Family',
    'Adventure',
    'Security',
    'Independence',
    'Creativity',
    'Health',
    'Career',
    'Knowledge',
    'Spirituality',
    'Loyalty',
    'Freedom',
    'Love',
    'Success',
    'Peace',
  ];

  for (let i = 0; i < values.length; i++) {
    await prisma.valuesMaster.upsert({
      where: { name: values[i] },
      update: {},
      create: {
        name: values[i],
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Values seeded');
}

async function seedAvatars() {
  logger.info('📝 Seeding avatars...');

  const avatars = [
    { name: 'SilentNomad' },
    { name: 'MoonWalker' },
    { name: 'HiddenSoul' },
    { name: 'CodeDreamer' },
    { name: 'DuskWanderer' },
    { name: 'NightRaven' },
    { name: 'EchoMuse' },
    { name: 'PhantomSky' },
    { name: 'SilverGhost' },
    { name: 'VoidSeeker' },
  ];

  for (let i = 0; i < avatars.length; i++) {
    await prisma.avatar.upsert({
      where: { name: avatars[i].name },
      update: {},
      create: {
        ...avatars[i],
        imageUrl: `https://api.example.com/avatars/${avatars[i].name.toLowerCase()}.png`,
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Avatars seeded');
}

async function seedRelationshipGoals() {
  logger.info('📝 Seeding relationship goals...');

  const goals = [
    { name: 'Casual Dating', description: 'Just having fun, no commitment' },
    { name: 'Relationship', description: 'Looking for something serious' },
    { name: 'Marriage', description: 'Looking to get married' },
    { name: 'Friendship', description: 'Just looking for friends' },
  ];

  for (let i = 0; i < goals.length; i++) {
    await prisma.relationshipGoal.upsert({
      where: { name: goals[i].name },
      update: {},
      create: {
        ...goals[i],
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Relationship goals seeded');
}

async function seedHobbies() {
  logger.info('📝 Seeding hobbies...');

  const hobbies = [
    'Reading',
    'Cooking',
    'Drawing',
    'Writing',
    'Photography',
    'Video Games',
    'Watching Movies',
    'Listening to Music',
    'Yoga',
    'Dancing',
  ];

  for (let i = 0; i < hobbies.length; i++) {
    await prisma.hobby.upsert({
      where: { name: hobbies[i] },
      update: {},
      create: {
        name: hobbies[i],
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Hobbies seeded');
}

async function seedGreenFlagsAndDealBreakers() {
  logger.info('📝 Seeding green flags and deal breakers...');

  const greenFlags = [
    'Good listener',
    'Ambitious',
    'Kind to strangers',
    'Has close friendships',
    'Good sense of humor',
    'Financially responsible',
  ];

  for (let i = 0; i < greenFlags.length; i++) {
    await prisma.greenFlag.upsert({
      where: { name: greenFlags[i] },
      update: {},
      create: {
        name: greenFlags[i],
        displayOrder: i,
      },
    });
  }

  const dealBreakers = [
    'Dishonest',
    'Not respectful',
    'No life goals',
    'Unresolved trauma',
    'Unwilling to compromise',
    'Controlling behavior',
  ];

  for (let i = 0; i < dealBreakers.length; i++) {
    await prisma.dealBreaker.upsert({
      where: { name: dealBreakers[i] },
      update: {},
      create: {
        name: dealBreakers[i],
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Green flags and deal breakers seeded');
}

async function seedLifestyleQuestions() {
  logger.info('📝 Seeding lifestyle questions...');

  const questions = [
    {
      question: 'How often do you exercise?',
      options: [
        { optionText: 'Never', score: 0 },
        { optionText: '1-2 times/week', score: 3 },
        { optionText: '3-4 times/week', score: 6 },
        { optionText: 'Daily', score: 9 },
      ],
    },
    {
      question: 'What is your drinking habit?',
      options: [
        { optionText: 'Never', score: 0 },
        { optionText: 'Occasionally', score: 3 },
        { optionText: 'Regularly', score: 6 },
        { optionText: 'Often', score: 9 },
      ],
    },
    {
      question: 'Smoking?',
      options: [
        { optionText: 'Never', score: 9 },
        { optionText: 'Quit', score: 6 },
        { optionText: 'Social smoker', score: 3 },
        { optionText: 'Regular smoker', score: 0 },
      ],
    },
  ];

  for (let i = 0; i < questions.length; i++) {
    const q = await prisma.lifestyleQuestion.upsert({
      where: { id: i + 1 },
      update: {},
      create: {
        id: i + 1,
        question: questions[i].question,
        displayOrder: i,
      },
    });

    for (let j = 0; j < questions[i].options.length; j++) {
      await prisma.lifestyleOption.upsert({
        where: {
          id: (q.id * 1000 + j), // Create a unique ID based on question and option
        },
        update: {},
        create: {
          questionId: q.id,
          optionText: questions[i].options[j].optionText,
          score: questions[i].options[j].score,
          displayOrder: j,
        },
      });
    }
  }

  logger.info('✅ Lifestyle questions seeded');
}

async function seedProfilePrompts() {
  logger.info('📝 Seeding profile prompts...');

  const prompts = [
    'My ideal weekend is...',
    'I am passionate about...',
    'People say I am...',
    'My hidden talent is...',
    'I can talk for hours about...',
  ];

  for (let i = 0; i < prompts.length; i++) {
    await prisma.profilePrompt.upsert({
      where: { id: i + 1 },
      update: {},
      create: {
        promptText: prompts[i],
        displayOrder: i,
      },
    });
  }

  logger.info('✅ Profile prompts seeded');
}

async function main() {
  try {
    logger.info('🌱 Starting database seed...');

    await seedGenders();
    await seedAvatars();
    await seedRelationshipGoals();
    await seedInterestCategories();
    await seedInterests();
    await seedPersonalityTraits();
    await seedCommunicationStyles();
    await seedValues();
    await seedHobbies();
    await seedGreenFlagsAndDealBreakers();
    await seedLifestyleQuestions();
    await seedProfilePrompts();

    logger.info('✅ Database seeding completed successfully!');
  } catch (error) {
    logger.error('❌ Error seeding database:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
