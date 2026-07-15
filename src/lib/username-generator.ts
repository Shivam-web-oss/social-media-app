const adjectives = [
  'Lazy', 'Crazy', 'Silent', 'Happy', 'Cool', 'Wild', 'Brave', 'Calm', 'Fast', 'Slow',
  'Smart', 'Funny', 'Sweet', 'Salty', 'Bitter', 'Spicy', 'Cold', 'Hot', 'Bright', 'Dark',
  'Golden', 'Silver', 'Crimson', 'Azure', 'Emerald', 'Mystic', 'Magic', 'Lunar', 'Solar', 'Cosmic',
  'Ethereal', 'Wandering', 'Hidden', 'Lost', 'Found', 'Radiant', 'Gloomy', 'Jolly', 'Grumpy', 'Sleepy',
  'Bold', 'Kind', 'Wise', 'Vibrant', 'Mellow', 'Quick', 'Steady', 'Loyal', 'Feisty', 'Zen'
];

const nouns = [
  'Boy', 'Girl', 'Nomad', 'Walker', 'Soul', 'Dreamer', 'Wanderer', 'Raven', 'Muse', 'Sky',
  'Ghost', 'Seeker', 'Hunter', 'Knight', 'Ninja', 'Pilot', 'Captain', 'Sailor', 'Scout', 'Ranger',
  'Wizard', 'Witch', 'Fairy', 'Dragon', 'Phoenix', 'Lion', 'Tiger', 'Wolf', 'Fox', 'Bear',
  'Panda', 'Koala', 'Cat', 'Dog', 'Bird', 'Fish', 'Star', 'Moon', 'Sun', 'Heart',
  'Spirit', 'Shadow', 'Flame', 'Storm', 'Frost', 'Leaf', 'River', 'Mountain', 'Cloud', 'Ocean'
];

export function generateRandomUsername(includeNumber: boolean = true): string {
  const adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  
  if (!includeNumber) {
    return `${adjective}${noun}`.toLowerCase();
  }

  const randomNumber = Math.floor(Math.random() * 900) + 100; // 100-999
  return `${adjective}${noun}${randomNumber}`.toLowerCase();
}
