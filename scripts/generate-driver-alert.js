const fs = require('fs');
const path = require('path');

const sampleRate = 22050;
const durationSeconds = 1.35;
const sampleCount = Math.floor(sampleRate * durationSeconds);
const dataSize = sampleCount * 2;
const buffer = Buffer.alloc(44 + dataSize);

buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + dataSize, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(1, 22);
buffer.writeUInt32LE(sampleRate, 24);
buffer.writeUInt32LE(sampleRate * 2, 28);
buffer.writeUInt16LE(2, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(dataSize, 40);

const pulses = [
  { start: 0.05, end: 0.30, frequency: 880 },
  { start: 0.43, end: 0.68, frequency: 1046.5 },
  { start: 0.81, end: 1.06, frequency: 880 }
];

for (let i = 0; i < sampleCount; i++) {
  const time = i / sampleRate;
  let sample = 0;
  for (const pulse of pulses) {
    if (time >= pulse.start && time <= pulse.end) {
      const progress = (time - pulse.start) / (pulse.end - pulse.start);
      const envelope = Math.min(1, progress * 16, (1 - progress) * 16);
      sample += Math.sin(2 * Math.PI * pulse.frequency * time) * envelope * 0.55;
    }
  }
  const pcm = Math.max(-1, Math.min(1, sample)) * 32767;
  buffer.writeInt16LE(Math.round(pcm), 44 + i * 2);
}

const output = path.join(__dirname, '..', 'assets', 'driver-alert.wav');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, buffer);
console.log('Generated driver request alert:', output);
