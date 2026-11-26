import React from 'react';
import {
  Track,
  Himalayas,
  KalankiUnderpass,
  SwayambhuStupa,
  DashainKites,
  Atmosphere,
  FinishLine,
  Obstacles,
  EnvironmentDecorations,
} from '../components/game/Environment';

/**
 * World Module (world.js)
 * Consolidates the complete Ring Road environment:
 * - Himalayan panorama terrain
 * - PBR asphalt highway with concrete sidewalks and curbs
 * - Authentic roadside foliage, wooden utility poles, and suburban/Newari architecture
 * - Dynamic lighting, shadows, and skybox
 */
export function GameWorld({ followRef, shadowSize = 2048, obstacles = [] }) {
  return (
    <>
      {/* Lighting, Atmospheric Haze, and Sky */}
      <Atmosphere followRef={followRef} shadowSize={shadowSize} />

      {/* Main Spline Track Strip & Sidewalks */}
      <Track />

      {/* Circuit Landmarks & Foliage */}
      <EnvironmentDecorations />

      {/* Start / Finish Mega Gantry */}
      <FinishLine />

      {/* Traffic Barricades & Road Hazards */}
      <Obstacles obstacles={obstacles} />
    </>
  );
}
