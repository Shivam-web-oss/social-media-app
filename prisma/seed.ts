import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  try {
    console.log('Starting database seed (Manual Upsert Strategy)...');

    // 1. Genders
    console.log('Seeding genders...');
    const genders = [
      { name: 'Male', displayOrder: 1 },
      { name: 'Female', displayOrder: 2 },
      { name: 'Non-Binary', displayOrder: 3 },
      { name: 'Prefer not to say', displayOrder: 4 },
    ];
    for (const gender of genders) {
      const existing = await prisma.gender.findUnique({ where: { name: gender.name } });
      if (!existing) {
        await prisma.gender.create({ data: gender });
      }
    }

    // 2. Avatars
    console.log('Seeding avatars...');
    const avatars = ['SilentNomad', 'MoonWalker', 'HiddenSoul', 'CodeDreamer', 'DuskWanderer', 'NightRaven', 'EchoMuse', 'PhantomSky', 'SilverGhost', 'VoidSeeker'];
    for (let i = 0; i < avatars.length; i++) {
      const existing = await prisma.avatar.findUnique({ where: { name: avatars[i] } });
      if (!existing) {
        await prisma.avatar.create({
          data: {
            name: avatars[i],
            imageUrl: `https://api.example.com/avatars/${avatars[i].toLowerCase()}.png`,
            displayOrder: i,
          },
        });
      }
    }

    // 3. Relationship Goals
    console.log('Seeding relationship goals...');
    const goals = [
      { name: 'Casual Dating', description: 'Just having fun, no commitment' },
      { name: 'Relationship', description: 'Looking for something serious' },
      { name: 'Marriage', description: 'Looking to get married' },
      { name: 'Friendship', description: 'Just looking for friends' },
    ];
    for (let i = 0; i < goals.length; i++) {
      const existing = await prisma.relationshipGoal.findUnique({ where: { name: goals[i].name } });
      if (!existing) {
        await prisma.relationshipGoal.create({ data: { ...goals[i], displayOrder: i } });
      }
    }

    // 4. Interest Categories + Interests
    console.log('Seeding interest categories and interests...');
    const categoriesWithInterests: { name: string; icon: string; interests: { name: string; description?: string }[] }[] = [
      {
        name: 'Sports', icon: '⚽',
        interests: [
          { name: 'Football', description: 'Soccer and American football' },
          { name: 'Basketball' },
          { name: 'Tennis' },
          { name: 'Swimming' },
          { name: 'Cricket' },
        ],
      },
      {
        name: 'Music', icon: '🎵',
        interests: [
          { name: 'Pop' },
          { name: 'Rock' },
          { name: 'Classical' },
          { name: 'Jazz' },
          { name: 'Hip-Hop' },
        ],
      },
      {
        name: 'Art', icon: '🎨',
        interests: [
          { name: 'Painting' },
          { name: 'Photography' },
          { name: 'Sculpture' },
          { name: 'Digital Art' },
          { name: 'Calligraphy' },
        ],
      },
      {
        name: 'Travel', icon: '✈️',
        interests: [
          { name: 'Backpacking', description: 'Budget-friendly adventure travel' },
          { name: 'Road Trips' },
          { name: 'Beach Vacations' },
          { name: 'Cultural Tours' },
          { name: 'Solo Travel' },
        ],
      },
      {
        name: 'Food', icon: '🍽️',
        interests: [
          { name: 'Italian Cuisine' },
          { name: 'Japanese Cuisine' },
          { name: 'Mexican Cuisine' },
          { name: 'Indian Cuisine' },
          { name: 'Baking' },
        ],
      },
      {
        name: 'Technology', icon: '💻',
        interests: [
          { name: 'Artificial Intelligence' },
          { name: 'Web Development' },
          { name: 'Cybersecurity' },
          { name: 'Gaming Tech' },
          { name: 'Robotics' },
        ],
      },
      {
        name: 'Books', icon: '📚',
        interests: [
          { name: 'Fiction' },
          { name: 'Non-Fiction' },
          { name: 'Science Fiction' },
          { name: 'Fantasy' },
          { name: 'Self-Help' },
        ],
      },
      {
        name: 'Movies', icon: '🎬',
        interests: [
          { name: 'Action' },
          { name: 'Comedy' },
          { name: 'Drama' },
          { name: 'Horror' },
          { name: 'Sci-Fi' },
        ],
      },
      {
        name: 'Gaming', icon: '🎮',
        interests: [
          { name: 'RPG', description: 'Role-playing games' },
          { name: 'FPS', description: 'First-person shooters' },
          { name: 'Strategy' },
          { name: 'Puzzle' },
          { name: 'Multiplayer Online' },
        ],
      },
      {
        name: 'Fitness', icon: '💪',
        interests: [
          { name: 'Weight Training' },
          { name: 'Cardio' },
          { name: 'Pilates' },
          { name: 'CrossFit' },
          { name: 'Martial Arts' },
        ],
      },
    ];

    for (const cat of categoriesWithInterests) {
      let category = await prisma.interestCategory.findUnique({ where: { name: cat.name } });
      if (!category) {
        category = await prisma.interestCategory.create({ data: { name: cat.name, icon: cat.icon } });
      }
      for (let i = 0; i < cat.interests.length; i++) {
        const interest = cat.interests[i];
        const existing = await prisma.interest.findFirst({
          where: { categoryId: category.id, name: interest.name },
        });
        if (!existing) {
          await prisma.interest.create({
            data: {
              categoryId: category.id,
              name: interest.name,
              description: interest.description,
              displayOrder: i,
            },
          });
        }
      }
    }

    // 5. Hobbies (used for both hobbies and lifestyle screens in onboarding)
    console.log('Seeding hobbies...');
    const hobbyData = [
      // Hobby-like
      { name: 'Cooking', icon: '🍳' },
      { name: 'Reading', icon: '📖' },
      { name: 'Traveling', icon: '✈️' },
      { name: 'Photography', icon: '📸' },
      { name: 'Gardening', icon: '🌱' },
      { name: 'Painting', icon: '🎨' },
      { name: 'Dancing', icon: '💃' },
      { name: 'Singing', icon: '🎤' },
      { name: 'Hiking', icon: '🥾' },
      { name: 'Cycling', icon: '🚴' },
      { name: 'Running', icon: '🏃' },
      { name: 'Yoga', icon: '🧘' },
      { name: 'Meditation', icon: '🧠' },
      { name: 'Writing', icon: '✍️' },
      { name: 'Board Games', icon: '🎲' },
      { name: 'Video Games', icon: '🎮' },
      { name: 'Bird Watching', icon: '🐦' },
      { name: 'Stargazing', icon: '🔭' },
      // Lifestyle-like
      { name: 'Morning Person', icon: '🌅' },
      { name: 'Night Owl', icon: '🦉' },
      { name: 'Foodie', icon: '🍕' },
      { name: 'Fitness Enthusiast', icon: '💪' },
      { name: 'Homebody', icon: '🏠' },
      { name: 'Adventurer', icon: '🧗' },
      { name: 'Social Butterfly', icon: '🦋' },
      { name: 'Bookworm', icon: '🐛' },
      { name: 'Tech Geek', icon: '🖥️' },
      { name: 'Nature Lover', icon: '🌿' },
      { name: 'Pet Lover', icon: '🐾' },
      { name: 'Minimalist', icon: '✨' },
      { name: 'Organized', icon: '📋' },
      { name: 'Spontaneous', icon: '🎉' },
      { name: 'Early Riser', icon: '⏰' },
    ];
    for (let i = 0; i < hobbyData.length; i++) {
      const existing = await prisma.hobby.findUnique({ where: { name: hobbyData[i].name } });
      if (!existing) {
        await prisma.hobby.create({
          data: {
            name: hobbyData[i].name,
            icon: hobbyData[i].icon,
            displayOrder: i,
          },
        });
      }
    }

    // 6. ValuesMaster
    console.log('Seeding values...');
    const valueData = [
      { name: 'Family', description: 'Putting family first', icon: '👨‍👩‍👧‍👦' },
      { name: 'Honesty', description: 'Truthfulness and transparency', icon: '🤝' },
      { name: 'Ambition', description: 'Drive to achieve goals', icon: '🚀' },
      { name: 'Compassion', description: 'Kindness and empathy toward others', icon: '💛' },
      { name: 'Creativity', description: 'Expressing yourself through art or ideas', icon: '🎨' },
      { name: 'Freedom', description: 'Independence and personal liberty', icon: '🕊️' },
      { name: 'Growth', description: 'Continuous self-improvement', icon: '🌱' },
      { name: 'Loyalty', description: 'Standing by those you care about', icon: '🤍' },
      { name: 'Security', description: 'Stability and safety in life', icon: '🛡️' },
      { name: 'Adventure', description: 'Seeking new experiences', icon: '🗺️' },
      { name: 'Health', description: 'Prioritizing physical and mental well-being', icon: '💚' },
      { name: 'Learning', description: 'Curiosity and pursuit of knowledge', icon: '📚' },
    ];
    for (let i = 0; i < valueData.length; i++) {
      const existing = await prisma.valuesMaster.findUnique({ where: { name: valueData[i].name } });
      if (!existing) {
        await prisma.valuesMaster.create({
          data: {
            name: valueData[i].name,
            description: valueData[i].description,
            displayOrder: i,
          },
        });
      }
    }

    // 7. Personality Traits (spectrums for slider UI)
    console.log('Seeding personality traits...');
    const traitData = [
      { name: 'Introvert-Extrovert', leftLabel: 'Introvert', rightLabel: 'Extrovert' },
      { name: 'Planner-Spontaneous', leftLabel: 'Planner', rightLabel: 'Spontaneous' },
      { name: 'Thinker-Feeler', leftLabel: 'Thinker', rightLabel: 'Feeler' },
      { name: 'Structured-Flexible', leftLabel: 'Structured', rightLabel: 'Flexible' },
      { name: 'Reserved-Outgoing', leftLabel: 'Reserved', rightLabel: 'Outgoing' },
      { name: 'Practical-Dreamer', leftLabel: 'Practical', rightLabel: 'Dreamer' },
      { name: 'Traditional-Modern', leftLabel: 'Traditional', rightLabel: 'Modern' },
      { name: 'Calm-Energetic', leftLabel: 'Calm', rightLabel: 'Energetic' },
    ];
    for (let i = 0; i < traitData.length; i++) {
      const existing = await prisma.personalityTrait.findUnique({ where: { name: traitData[i].name } });
      if (!existing) {
        await prisma.personalityTrait.create({
          data: {
            name: traitData[i].name,
            leftLabel: traitData[i].leftLabel,
            rightLabel: traitData[i].rightLabel,
            displayOrder: i,
          },
        });
      }
    }

    // 8. Communication Styles
    console.log('Seeding communication styles...');
    const commStyles = [
      { name: 'Texting', description: 'Prefer written messages and texts' },
      { name: 'Voice Calls', description: 'Enjoy talking on the phone' },
      { name: 'Video Calls', description: 'Like face-to-face virtual chats' },
      { name: 'In-Person', description: 'Prefer meeting and talking in real life' },
      { name: 'Social Media', description: 'Express yourself through posts and DMs' },
      { name: 'Letters & Notes', description: 'Thoughtful written expressions' },
    ];
    for (let i = 0; i < commStyles.length; i++) {
      const existing = await prisma.communicationStyle.findUnique({ where: { name: commStyles[i].name } });
      if (!existing) {
        await prisma.communicationStyle.create({
          data: {
            name: commStyles[i].name,
            description: commStyles[i].description,
            displayOrder: i,
          },
        });
      }
    }

    // 9. Green Flags
    console.log('Seeding green flags...');
    const greenFlags = [
      'Good listener',
      'Emotionally available',
      'Ambitious and driven',
      'Great sense of humor',
      'Kind to strangers & service staff',
      'Clear communicator',
      'Reliable and punctual',
      'Open-minded and curious',
      'Shows gratitude',
      'Respects boundaries',
    ];
    for (let i = 0; i < greenFlags.length; i++) {
      const existing = await prisma.greenFlag.findUnique({ where: { name: greenFlags[i] } });
      if (!existing) {
        await prisma.greenFlag.create({
          data: { name: greenFlags[i], displayOrder: i },
        });
      }
    }

    // 10. Deal Breakers
    console.log('Seeding deal breakers...');
    const dealBreakers = [
      'Dishonesty',
      'Rudeness to others',
      'Clinginess',
      'Unreliable',
      'Close-minded',
      'Poor hygiene',
      'Constant negativity',
      'Disrespectful behavior',
      'Gaslighting',
      'Financial irresponsibility',
    ];
    for (let i = 0; i < dealBreakers.length; i++) {
      const existing = await prisma.dealBreaker.findUnique({ where: { name: dealBreakers[i] } });
      if (!existing) {
        await prisma.dealBreaker.create({
          data: { name: dealBreakers[i], displayOrder: i },
        });
      }
    }

    // 11. Profile Prompts
    console.log('Seeding profile prompts...');
    const prompts = [
      'My simple pleasures in life are...',
      'A fun fact about me is...',
      'My ideal weekend involves...',
      'The best travel story I have is...',
      'My go-to comfort food is...',
      "I'm looking for someone who...",
      'The most spontaneous thing I have done is...',
      'My favorite way to unwind is...',
      'I value people who...',
      'Something I am passionate about is...',
      'My hidden talent is...',
      'The best advice I have ever received is...',
    ];
    for (let i = 0; i < prompts.length; i++) {
      const existing = await prisma.profilePrompt.findFirst({
        where: { promptText: prompts[i] },
      });
      if (!existing) {
        await prisma.profilePrompt.create({
          data: { promptText: prompts[i], displayOrder: i },
        });
      }
    }

    // 12. Lifestyle Questions
    console.log('Seeding lifestyle questions...');
    const lifestyleData = [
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
        question: 'What is your typical sleep schedule?',
        options: [
          { optionText: 'Early bird (bed by 10pm)', score: 0 },
          { optionText: 'Balanced (bed by 12am)', score: 3 },
          { optionText: 'Night owl (bed after 2am)', score: 6 },
          { optionText: 'Irregular / varies a lot', score: 9 },
        ],
      },
      {
        question: 'How would you describe your diet?',
        options: [
          { optionText: 'I eat whatever I want', score: 0 },
          { optionText: 'Mostly healthy with treats', score: 3 },
          { optionText: 'Strictly healthy / fitness diet', score: 6 },
          { optionText: 'I have dietary restrictions', score: 9 },
        ],
      },
      {
        question: 'How often do you go out socially?',
        options: [
          { optionText: 'Rarely (once a month)', score: 0 },
          { optionText: 'Occasionally (2-3 times/month)', score: 3 },
          { optionText: 'Often (once a week)', score: 6 },
          { optionText: 'Very often (multiple times/week)', score: 9 },
        ],
      },
      {
        question: 'What is your attitude toward smoking?',
        options: [
          { optionText: 'Non-smoker', score: 0 },
          { optionText: 'Occasionally socially', score: 3 },
          { optionText: 'Regular smoker', score: 6 },
          { optionText: 'Trying to quit', score: 9 },
        ],
      },
      {
        question: 'What is your attitude toward drinking?',
        options: [
          { optionText: 'Do not drink', score: 0 },
          { optionText: 'Occasionally / socially', score: 3 },
          { optionText: 'Regularly (weekends)', score: 6 },
          { optionText: 'Frequently', score: 9 },
        ],
      },
    ];

    for (let i = 0; i < lifestyleData.length; i++) {
      let q = await prisma.lifestyleQuestion.findFirst({
        where: { question: lifestyleData[i].question },
      });

      if (!q) {
        q = await prisma.lifestyleQuestion.create({
          data: { question: lifestyleData[i].question, displayOrder: i },
        });
      }

      for (let j = 0; j < lifestyleData[i].options.length; j++) {
        const opt = lifestyleData[i].options[j];
        const existingOption = await prisma.lifestyleOption.findFirst({
          where: { questionId: q.id, optionText: opt.optionText },
        });
        if (!existingOption) {
          await prisma.lifestyleOption.create({
            data: {
              questionId: q.id,
              optionText: opt.optionText,
              score: opt.score,
              displayOrder: j,
            },
          });
        }
      }
    }

    console.log('Database seeding completed successfully!');
  } catch (error) {
    console.error('Error seeding database:', error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
