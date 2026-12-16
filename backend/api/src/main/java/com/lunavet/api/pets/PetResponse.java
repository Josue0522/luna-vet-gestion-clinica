package com.lunavet.api.pets;

import java.time.LocalDate;
import java.time.OffsetDateTime;

public record PetResponse(
        long id,
        String name,
        String species,
        String breed,
        LocalDate birthDate,
        long ownerId,
        String ownerName,
        String ownerPhone,
        OffsetDateTime createdAt) {
}
