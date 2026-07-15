import React from 'react';
import TraitsScreen from './TraitsScreen';

interface CommunicationScreenProps {
  selectedStyles: string[];
  onToggleStyle: (style: string) => void;
  options?: string[];
}

export default function CommunicationScreen({ selectedStyles, onToggleStyle, options = [] }: CommunicationScreenProps) {
  return (
    <TraitsScreen
      selectedTraits={selectedStyles}
      onToggleTrait={onToggleStyle}
      title="How do you communicate?"
      description="Select your top 3 communication styles that fit you best."
      options={options}
      maxSelections={3}
    />
  );
}
