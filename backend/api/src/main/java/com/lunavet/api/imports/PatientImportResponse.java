package com.lunavet.api.imports;

public record PatientImportResponse(int rowsReceived, int ownersCreated, int petsCreated, int duplicatesSkipped) {
}
