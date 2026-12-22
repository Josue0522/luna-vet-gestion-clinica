package com.lunavet.api.auth;

import com.lunavet.api.clinic.ClinicTeamService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("local")
@RequestMapping("/api/v1/auth/invitations")
public class ClinicInvitationController {

    private final ClinicTeamService service;

    public ClinicInvitationController(ClinicTeamService service) {
        this.service = service;
    }

    @PostMapping("/preview")
    public ResponseEntity<ClinicTeamService.InvitationPreview> preview(
            @Valid @RequestBody TokenRequest request, Authentication authentication) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.preview(request.token(), authentication));
    }

    @PostMapping("/accept")
    public ResponseEntity<AcceptedInvitation> accept(
            @Valid @RequestBody AcceptRequest request, Authentication authentication) {
        long clinicId = service.accept(request.token(), request.name(), request.password(), authentication);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new AcceptedInvitation(clinicId));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> error(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).cacheControl(CacheControl.noStore()).body(exception.getBody());
    }

    public record TokenRequest(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token) { }
    public record AcceptRequest(@NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token,
                                @Size(max = 180) String name, @Size(max = 72) String password) { }
    public record AcceptedInvitation(long clinicId) { }
}
