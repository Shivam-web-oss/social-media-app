import React from 'react';
import TraitsScreen from './TraitsScreen';

interface HobbiesScreenProps {
  selectedHobbies: string[];
  onToggleHobby: (hobby: string) => void;
  options?: string[];
}

export default function HobbiesScreen({ selectedHobbies, onToggleHobby, options = [] }: HobbiesScreenProps) {
  return (
    <TraitsScreen
      selectedTraits={selectedHobbies}
      onToggleTrait={onToggleHobby}
      title="What are your hobbies?"
      description="Select your top 5 activities you enjoy doing in your free time."
      options={options}
      maxSelections={5}
    />
  );
}
