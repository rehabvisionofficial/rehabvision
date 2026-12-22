import { createContext, useContext } from 'react'
export const PatientContext = createContext(null)
export const usePatient = () => useContext(PatientContext)
