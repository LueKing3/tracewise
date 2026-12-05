import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/LearningResources.jsx', import.meta.url), 'utf8');

describe('LearningResources YouTube links & integrity', () => {
  it('contains the exact three provided YouTube URLs and titles', () => {
    const expected = [
      {
        title: 'Binary Search Algorithm – Theory + Code',
        url: 'https://youtu.be/TbbSJrY5GqQ?si=AhncWPR106pKxBXl',
      },
      {
        title: "Beginner's Binary Search Tutorial",
        url: 'https://youtu.be/eVuPCG5eIr4?si=l3ZG76qCOazpabFq',
      },
      {
        title: 'Binary Search Algorithm in 100 Seconds',
        url: 'https://youtu.be/MFhxShGxHWc?si=REGFz0DF7q3ob8Ie',
      },
    ];

    for (const item of expected) {
      assert.ok(source.includes(item.url), `Missing exact URL: ${item.url}`);
      assert.ok(source.includes(item.title), `Missing exact title: ${item.title}`);
    }
    assert.ok(source.includes('target="_blank"'));
    assert.ok(source.includes('rel="noopener noreferrer"'));
  });
});
