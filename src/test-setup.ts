import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// Vitest n'active pas les globales : le nettoyage automatique de Testing Library doit être branché ici.
afterEach(() => cleanup())
