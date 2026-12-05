import type { ComponentType } from 'react';
import type { LookId } from '../registry';
import type { LookHomeProps } from '../shared';
import Hub from './Hub';

export const LOOK_HOMES: Partial<Record<LookId, ComponentType<LookHomeProps>>> = { hub: Hub };
