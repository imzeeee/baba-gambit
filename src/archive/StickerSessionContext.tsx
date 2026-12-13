import {createContext} from 'react';
import type {StickerGameObservation} from './stickerBook';
export interface StickerSession {scope:StickerGameObservation['scope'];instanceId?:string;leaderId?:string}
export const StickerSessionContext=createContext<StickerSession>({scope:'practice'});
