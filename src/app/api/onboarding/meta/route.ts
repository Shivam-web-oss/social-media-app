import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/db';

export async function GET() {
  try {
    const [hobbies, traits, values, lifestyle, communication, genders, personalityTraits] = await Promise.all([
      prisma.hobby.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
      prisma.personalityTrait.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
      prisma.valuesMaster.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
      prisma.hobby.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }), // Fallback for lifestyle if no specific lifestyle table is used in UI
      prisma.communicationStyle.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
      prisma.gender.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
      prisma.personalityTrait.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }), // Fallback for traits if no specific traits table is used in UI
    ]);

    return NextResponse.json({
      success: true,
      data: {
        hobbies: hobbies.map(h => h.name),
        traits: traits.map(t => t.name),
        values: values.map(v => ({ id: v.name, label: v.name, icon: 'favorite' })), // Icons are hardcoded in UI for now
        lifestyle: hobbies.map(h => h.name), // Reusing hobbies for lifestyle as per current UI mapping
        communication: communication.map(c => c.name),
        genders: genders.map(g => g.name),
        personalityTraits: personalityTraits.map(pt => ({
          id: pt.id.toString(),
          name: pt.name,
          leftLabel: pt.leftLabel,
          rightLabel: pt.rightLabel
        }))
      }
    });
  } catch (error: any) {
    console.error('Error fetching onboarding meta:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
