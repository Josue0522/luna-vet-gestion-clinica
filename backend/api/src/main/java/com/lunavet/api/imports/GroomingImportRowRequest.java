package com.lunavet.api.imports;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

public record GroomingImportRowRequest(
        @NotNull LocalDate date,
        @Positive Integer turn,
        @NotBlank @Size(max = 120) String petName,
        @Size(max = 50) String species,
        @Size(max = 100) String breed,
        @NotBlank @Size(max = 180) String ownerName,
        @NotBlank @Size(max = 40) @Pattern(regexp = "^[+\\d\\s()-]{7,40}$") String phone,
        @Size(max = 254) @Email String email,
        LocalTime appointmentTime,
        boolean bath,
        boolean grooming,
        @Size(max = 160) String serviceName,
        @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal price,
        @Size(max = 2000) String observations) {
}
