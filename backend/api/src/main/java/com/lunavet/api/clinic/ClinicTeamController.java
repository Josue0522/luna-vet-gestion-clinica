package com.lunavet.api.clinic;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("local")
@RequestMapping("/api/v1/local/team")
public class ClinicTeamController {

    private final ClinicTeamService service;

    public ClinicTeamController(ClinicTeamService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<ClinicTeamService.Team> team() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.team());
    }

    @PostMapping("/invitations")
    public ResponseEntity<ClinicTeamService.IssuedInvitation> invite(@Valid @RequestBody InviteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore())
                .body(service.invite(request.email(), request.role()));
    }

    @DeleteMapping("/invitations/{id}")
    public ResponseEntity<Void> revoke(@PathVariable long id) {
        service.revoke(id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/members/{userId}")
    public ResponseEntity<Void> changeRole(@PathVariable long userId, @Valid @RequestBody RoleRequest request) {
        service.changeRole(userId, request.role());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/members/{userId}")
    public ResponseEntity<Void> removeMember(@PathVariable long userId) {
        service.removeMember(userId);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> error(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode()).body(exception.getBody());
    }

    public record InviteRequest(@NotBlank @Email @Size(max = 254) String email, @NotNull ClinicRole role) { }
    public record RoleRequest(@NotNull ClinicRole role) { }
}
