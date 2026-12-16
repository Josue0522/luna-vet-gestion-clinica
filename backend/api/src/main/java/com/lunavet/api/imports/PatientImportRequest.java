package com.lunavet.api.imports;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record PatientImportRequest(@NotEmpty @Size(max = 1000) List<@Valid PatientImportRowRequest> rows) {
}
