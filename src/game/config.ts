import Phaser from 'phaser';
import { BoatScene } from './BoatScene';
import { MenuScene } from './MenuScene';
import { SettingsScene } from './SettingsScene';
import { LevelSelectScene } from './LevelSelectScene';
import { AchievementsScene } from './AchievementsScene';
import { StatsScene } from './StatsScene';

export function createGame(parent: string): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: 640,
    height: 960,
    backgroundColor: '#0f172a',
    input: { activePointers: 3 },
    scene: [MenuScene, LevelSelectScene, AchievementsScene, StatsScene, SettingsScene, BoatScene],


    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
  };

  return new Phaser.Game(config);
}