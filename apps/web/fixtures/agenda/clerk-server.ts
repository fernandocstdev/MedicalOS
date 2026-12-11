// Sustituto de @clerk/nextjs/server SOLO para el banco de pruebas; ver clerk-client.tsx.
import { NextResponse } from 'next/server';

export const auth = async () => ({ orgId: 'fixture', userId: 'fixture', getToken: async () => 'fixture' });
export const currentUser = async () => null;
export const createRouteMatcher = () => () => true;
export const clerkMiddleware = () => () => NextResponse.next();
