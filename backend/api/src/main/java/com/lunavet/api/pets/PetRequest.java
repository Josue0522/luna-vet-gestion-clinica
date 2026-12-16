package com.lunavet.api.pets;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record PetRequest(
        @NotBlank @Size(max = 120) String name,
        @Size(max = 50) String species,
        @Size(max = 100) String breed,
        @PastOrPresent LocalDate birthDate,
        @NotNull @Positive Long ownerId) {
}
