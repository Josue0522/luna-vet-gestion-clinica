package com.lunavet.api.imports;

public record GroomingImportResponse(
        int rowsReceived,
        int ownersCreated,
        int petsCreated,
        int appointmentsCreated,
        int duplicatesSkipped) {
}
