import {createContext} from 'react';
/** UI-only persistence guard; game rules and observations still run normally. */
export const DebugPreviewContext=createContext(false);
