import 'package:flutter/material.dart';
import 'api.dart';

class ActionButton extends StatefulWidget {
  final String label;
  final Future<void> Function()? action;
  const ActionButton(this.label, this.action, {super.key});
  @override
  State<ActionButton> createState() => _ActionButtonState();
}

class _ActionButtonState extends State<ActionButton> {
  bool busy = false;
  String? error;
  Future<void> run() async {
    if (busy || widget.action == null) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.action!();
    } catch (e) {
      if (mounted) {
        setState(
          () => error = e is ApiFailure
              ? e.message
              : 'Unable to finish. Refresh and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      FilledButton(
        onPressed: busy || widget.action == null ? null : run,
        child: Text(busy ? 'Please wait…' : widget.label),
      ),
      if (error != null)
        Semantics(
          liveRegion: true,
          child: Text(
            error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        ),
    ],
  );
}

class RemoteList extends StatefulWidget {
  final Future<Json> Function() load;
  final List<Widget> Function(Json data, Future<void> Function() refresh)
  content;
  const RemoteList({super.key, required this.load, required this.content});
  @override
  State<RemoteList> createState() => _RemoteListState();
}

class _RemoteListState extends State<RemoteList> {
  late Future<Json> result = widget.load();
  Future<void> refresh() async {
    if (!mounted) return;
    final next = widget.load();
    setState(() {
      result = next;
    });
    try {
      await next;
    } catch (_) {
      /* The FutureBuilder displays the error. */
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Json>(
    future: result,
    builder: (context, snapshot) {
      if (snapshot.hasError) {
        return Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  snapshot.error is ApiFailure
                      ? snapshot.error.toString()
                      : 'Unable to load this screen.',
                ),
                TextButton(onPressed: refresh, child: const Text('Retry')),
              ],
            ),
          ),
        );
      }
      if (!snapshot.hasData) {
        return const Center(child: CircularProgressIndicator());
      }
      return RefreshIndicator(
        onRefresh: refresh,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 36),
          physics: const AlwaysScrollableScrollPhysics(),
          children: widget.content(snapshot.requireData, refresh),
        ),
      );
    },
  );
}

class SectionTitle extends StatelessWidget {
  final String text;
  const SectionTitle(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 16, bottom: 8),
    child: Text(text, style: Theme.of(context).textTheme.titleLarge),
  );
}

Future<bool> confirmAction(
  BuildContext context,
  String question,
  String label,
) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(question),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Go back'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(label),
          ),
        ],
      ),
    ) ??
    false;
