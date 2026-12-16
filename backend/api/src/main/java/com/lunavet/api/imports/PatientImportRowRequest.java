package com.lunavet.api.imports;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record PatientImportRowRequest(
        @NotBlank @Size(max = 180) String ownerName,
        @NotBlank @Size(max = 40) @Pattern(regexp = "^[+\\d\\s()-]{7,40}$") String phone,
        @Email @Size(max = 254) String email,
        @NotBlank @Size(max = 120) String petName,
        @Size(max = 50) String species,
        @Size(max = 100) String breed) {
}
