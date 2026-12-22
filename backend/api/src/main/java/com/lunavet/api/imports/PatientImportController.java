package com.lunavet.api.imports;

import com.lunavet.api.clinic.ClinicContext;
import com.lunavet.api.clinic.ClinicRole;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.context.annotation.Profile;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("local")
@RequestMapping("/api/v1/imports")
public class PatientImportController {

    private final PatientImportService importService;
    private final GroomingImportService groomingImportService;
    private final GroomingAiService groomingAiService;
    private final ClinicContext clinicContext;

    public PatientImportController(
            PatientImportService importService,
            GroomingImportService groomingImportService,
            GroomingAiService groomingAiService,
            ClinicContext clinicContext) {
        this.importService = importService;
        this.groomingImportService = groomingImportService;
        this.groomingAiService = groomingAiService;
        this.clinicContext = clinicContext;
    }

    @PostMapping("/patients")
    public PatientImportResponse importPatients(@Valid @RequestBody PatientImportRequest request) {
        return importService.importRows(request);
    }

    @PostMapping("/grooming")
    public GroomingImportResponse importGroomingRecords(@Valid @RequestBody GroomingImportRequest request) {
        return groomingImportService.importRows(request);
    }

    @PostMapping(value = "/grooming/extract", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public GroomingAiExtractionResponse extractGroomingRecords(@RequestParam("files") List<MultipartFile> files) {
        clinicContext.requireRole(ClinicRole.CLINIC_ADMIN);
        return groomingAiService.extract(files);
    }
}
