package com.lunavet.api.imports;

import java.util.List;

public record GroomingAiExtractionRow(
        String date,
        String turn,
        String petName,
        String breed,
        String ownerName,
        String phone,
        String appointmentTime,
        String bath,
        String grooming,
        String price,
        String observations,
        List<String> reviewFlags) {
}
